// Read-only source/lockfile inventory. No dependencies executed, no environment
// files read, no token/key values included in output.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
function files(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (['node_modules','.git','.next','generated'].includes(entry.name)) return [];
    const p=path.join(dir,entry.name);
    return entry.isDirectory() ? files(p) : /\.(js|cjs|mjs|ts|tsx|html|xml|java|kt|json)$/.test(p) ? [p] : [];
  });
}
const report = { sourceFileCount: 0, publicSecretCandidates: [], codeExecutionSinks: [], outboundRequestLocations: [], lockfiles: [] };
for (const dir of ['www','m3dl-backend/src','m3dl-website/src','android/app/src/main']) {
  for (const file of files(path.join(root,dir))) {
    report.sourceFileCount++;
    const relative=path.relative(root,file).replaceAll('\\','/');
    const text=fs.readFileSync(file,'utf8');
    const isPublic=!dir.startsWith('m3dl-backend');
    text.split(/\r?\n/).forEach((line,index)=>{
      if (dir==='m3dl-backend/src' && /\b(?:eval\s*\(|new Function\s*\(|require\(['"](?:node:)?child_process|execSync\s*\(|spawn\s*\()/.test(line)) report.codeExecutionSinks.push({file:relative,line:index+1});
      if (dir==='m3dl-backend/src' && /\bfetch\s*\(|axios\.(?:get|post|request)\s*\(|https?\.(?:get|request)\s*\(/.test(line)) report.outboundRequestLocations.push({file:relative,line:index+1});
      if (isPublic && /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[A-Za-z0-9_-]{12,}/.test(line)) report.publicSecretCandidates.push({file:relative,line:index+1,type:'private-key-or-secret-key'});
      if (isPublic) for(const match of line.matchAll(/eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g)) {
        try { if(JSON.parse(Buffer.from(match[1],'base64url')).role==='service_role') report.publicSecretCandidates.push({file:relative,line:index+1,type:'service-role-jwt'}); } catch {}
      }
    });
  }
}
for(const dir of ['.','m3dl-backend','m3dl-website']) {
  const lock=JSON.parse(fs.readFileSync(path.join(root,dir,'package-lock.json')));
  const entries=Object.entries(lock.packages||{}).filter(([k])=>k);
  report.lockfiles.push({project:dir,packageCount:entries.length,missingIntegrity:entries.filter(([k,v])=>v.resolved&&!v.integrity&&!v.link).map(([k])=>k),nonRegistrySources:entries.filter(([k,v])=>v.resolved&&!v.resolved.startsWith('https://registry.npmjs.org/')).map(([k])=>k),lifecycleScripts:entries.filter(([k,v])=>v.hasInstallScript).map(([k])=>k),multer:lock.packages?.['node_modules/multer']?.version||null});
}
fs.writeFileSync(path.join(__dirname,'security-inventory-results.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
