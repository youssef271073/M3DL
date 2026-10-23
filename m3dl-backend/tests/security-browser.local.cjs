// Benign XSS marker and fake-token readability only. No exfiltration endpoint,
// application bootstrap, credentials, database, or external connections.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const script = fs.readFileSync(path.resolve(__dirname, '../../www/js/dashboard-bindings.js'));
const marker = `<img src="/missing-marker" onerror="window.__xssExecuted=true;window.__tokenReadable=localStorage.getItem('token')==='fixture-only-token'">`;
http.createServer((req,res) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'");
  if (req.url === '/dashboard-bindings.js') { res.setHeader('Content-Type','text/javascript'); return res.end(script); }
  if (req.url !== '/') { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.end(`<!doctype html><html><body data-m3dl-page="trainee-home"><h1>Isolated XSS marker test</h1><div id="leaderboardList"></div>
  <script>
  localStorage.clear();localStorage.setItem('token','fixture-only-token');
  window.__xssExecuted=false;window.__tokenReadable=false;
  window.M3DLAPI={requireAuth:()=>true,setText:()=>{},fetch:async p=>{
    if(p==='/auth/me')return {user:{name:'Fixture',role:'trainee'}};
    if(p==='/achievements/mine')return [];
    if(p.startsWith('/leaderboard/full'))return {entries:[{rank:1,displayName:${JSON.stringify(marker)},score:1}]};
    return {};
  }};
  </script><script src="/dashboard-bindings.js"></script></body></html>`);
}).listen(4602,'127.0.0.1',()=>console.log('Isolated security browser fixture http://127.0.0.1:4602'));
