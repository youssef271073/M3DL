/**
 * Global teardown for Playwright tests.
 * Runs once after all test suites complete.
 */
async function globalTeardown() {
  console.log('=== M3DL E2E Test Suite - Global Teardown ===');
  console.log('Test run complete.');
  console.log('Reports available in: playwright-report/');
  console.log('Screenshots available in: test-results/screenshots/');
}

module.exports = globalTeardown;