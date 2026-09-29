/**
 * Console monitoring helpers for E2E tests.
 * Captures console errors, warnings, and JS exceptions for analysis.
 */
class ConsoleMonitor {
  constructor(page) {
    this.page = page;
    this.errors = [];
    this.warnings = [];
    this.pageErrors = [];
    this.consoleMessages = [];
  }

  start() {
    this.page.on('console', msg => {
      this.consoleMessages.push(msg);
      if (msg.type() === 'error') this.errors.push(msg.text());
      if (msg.type() === 'warning') this.warnings.push(msg.text());
    });
    this.page.on('pageerror', err => this.pageErrors.push(err.message));
  }

  stop() {
    this.page.removeAllListeners('console');
    this.page.removeAllListeners('pageerror');
  }

  getCriticalErrors() {
    return this.errors.filter(e =>
      e.includes('undefined') || e.includes('null') ||
      e.includes('Failed to load') || e.includes('Cannot') ||
      e.includes('Uncaught') || e.includes('TypeError') ||
      e.includes('ReferenceError')
    );
  }

  getNetworkErrors() {
    return this.errors.filter(e =>
      e.includes('404') || e.includes('403') || e.includes('500') ||
      e.includes('Failed to load') || e.includes('NetworkError') ||
      e.includes('net::')
    );
  }

  hasCriticalErrors() {
    return this.getCriticalErrors().length > 0;
  }

  getSummary() {
    return {
      totalConsoleMessages: this.consoleMessages.length,
      errors: this.errors.length,
      warnings: this.warnings.length,
      pageErrors: this.pageErrors.length,
      criticalErrors: this.getCriticalErrors(),
      networkErrors: this.getNetworkErrors(),
    };
  }

  assertNoCriticalErrors(threshold = 0) {
    const critical = this.getCriticalErrors();
    if (critical.length > threshold) {
      throw new Error(`Found ${critical.length} critical console errors:\n${critical.join('\n')}`);
    }
  }

  assertNoPageErrors() {
    if (this.pageErrors.length > 0) {
      throw new Error(`Found ${this.pageErrors.length} uncaught page errors:\n${this.pageErrors.join('\n')}`);
    }
  }
}

module.exports = { ConsoleMonitor };