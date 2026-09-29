// Boot test: verifies the backend server starts without errors
process.env.PORT = '5997';
const path = require('path');
const backendDir = path.join(__dirname, '..', 'm3dl-backend');
// Load .env from backend dir using backend's dotenv
require(path.join(backendDir, 'node_modules', 'dotenv')).config({ path: path.join(backendDir, '.env') });

const server = require(path.join(backendDir, 'src', 'server'));
setTimeout(() => {
  console.log('BACKEND BOOT OK');
  process.exit(0);
}, 2000);
