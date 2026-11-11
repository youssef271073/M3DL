// Bump the Android version only in the isolated release staging directory.
const fs = require('fs');
const path = require('path');
const root = process.argv[2];
if (!root) throw new Error('Expected a release staging directory');
const file = path.join(root, 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(file, 'utf8');
if (!/versionCode\s+5\b/.test(gradle) || !/versionName\s+"2\.1\.2"/.test(gradle)) {
  throw new Error('Unexpected Android version; refusing to change it');
}
gradle = gradle.replace(/versionCode\s+5\b/, 'versionCode 6');
gradle = gradle.replace(/versionName\s+"2\.1\.2"/, 'versionName "2.1.3"');
fs.writeFileSync(file, gradle);
console.log('Staged Android version 2.1.3 (6)');
