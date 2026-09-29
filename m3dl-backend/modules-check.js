// Verify routes module + freeze + announcements modules load without error.
require('./src/controllers/freeze.controller');
require('./src/controllers/announcements.controller');
require('./src/services/freeze.service');
require('./src/routes');
console.log('ALL MODULES LOAD OK');
process.exit(0);