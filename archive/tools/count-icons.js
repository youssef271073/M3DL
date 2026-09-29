const fs = require('fs');

// Root HTML files (not in www/)
const rootFiles = fs.readdirSync('.').filter(f => 
  f.endsWith('.html') && 
  !f.includes('www') && 
  !f.includes('m3dl-website') && 
  !f.includes('playwright') && 
  f !== 'node_modules'
);

let total = 0;
let fileCount = 0;

console.log('=== Icon References in Root HTML ===');
for (const file of rootFiles) {
  const content = fs.readFileSync(file, 'utf-8');
  // Match src="www/svg/*.png" or src="www/svg/*.jpg"
  const matches = content.match(/src="www\/svg\/[^"]+\.(png|jpg)"/g);
  if (matches && matches.length > 0) {
    console.log(`  ${file}: ${matches.length} icons`);
    total += matches.length;
    fileCount++;
  }
}

console.log(`\nRoot total: ${total} icons across ${fileCount} files`);

// WWW HTML files
const wwwFiles = fs.readdirSync('www').filter(f => f.endsWith('.html'));
let wwwTotal = 0;
let wwwFileCount = 0;

console.log('\n=== Icon References in www HTML ===');
for (const file of wwwFiles) {
  const content = fs.readFileSync('www/' + file, 'utf-8');
  const matches = content.match(/src="svg\/[^"]+\.(png|jpg)"/g);
  if (matches && matches.length > 0) {
    console.log(`  ${file}: ${matches.length} icons`);
    wwwTotal += matches.length;
    wwwFileCount++;
  }
}

console.log(`\nwww total: ${wwwTotal} icons across ${wwwFileCount} files`);
console.log(`\n=== GRAND TOTAL: ${total + wwwTotal} icon references ===`);