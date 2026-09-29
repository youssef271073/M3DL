// Boots the backend on a dedicated port for verification.
process.env.PORT = process.env.BOOT_PORT || '5199';
require('../src/server');
