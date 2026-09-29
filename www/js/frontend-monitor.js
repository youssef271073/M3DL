window.onerror = function(message, source, lineno, colno, error) {
  const logPayload = {
    timestamp: new Date().toISOString(),
    level: 'error',
    service: 'm3dl-frontend',
    message: message,
    metadata: { source, lineno, colno, stack: error ? error.stack : undefined }
  };
  console.log(JSON.stringify(logPayload));
  // Sentry placeholder: if (window.Sentry) Sentry.captureException(error);
};

window.onunhandledrejection = function(event) {
  const logPayload = {
    timestamp: new Date().toISOString(),
    level: 'error',
    service: 'm3dl-frontend',
    message: 'Unhandled Promise Rejection',
    metadata: { reason: event.reason }
  };
  console.log(JSON.stringify(logPayload));
};
