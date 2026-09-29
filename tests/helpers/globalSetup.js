/**
 * Global setup for Playwright tests.
 * Runs once before all test suites.
 */
const { chromium } = require('@playwright/test');

async function globalSetup() {
  console.log('=== M3DL E2E Test Suite - Global Setup ===');
  console.log('Setting up test environment...');

  // Verify required environment variables
  const requiredVars = [];
  const missingVars = requiredVars.filter(v => !process.env[v]);

  if (missingVars.length > 0) {
    console.log(`Warning: Missing environment variables: ${missingVars.join(', ')}`);
    console.log('Using default values from config.js');
  }

  // Create test results directories
  const fs = require('fs');
  const dirs = [
    'test-results',
    'test-results/screenshots',
    'test-results/traces',
    'test-results/videos',
  ];

  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`Created directory: ${dir}`);
    }
  });

  console.log('Global setup complete.');
}

module.exports = globalSetup;