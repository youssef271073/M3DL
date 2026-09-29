/**
 * M3DL Slack Alerts — send a formatted message to a Slack incoming webhook.
 *
 * Usage:
 *   await sendSlackAlert('Server error: ...', 'critical');
 *   await sendSlackAlert('Cache hit rate dropped below 60%', 'warning');
 *
 * Safety rules:
 *   - No-op when SLACK_WEBHOOK_URL is not configured.
 *   - HTTP timeout so a slow/failing webhook never blocks the request caller.
 *   - Internal cooldown (30s per unique message) prevents a burst of identical
 *     500s from flooding the Slack channel.
 *   - Never throws — all failures are swallowed and logged via console.
 */

const { URL } = require('url');

const COOLDOWN_MS = 30 * 1000;
const lastSentAt = new Map();

const SEVERITY_META = {
  critical: { emoji: '🚨', color: 'danger' },
  warning: { emoji: '⚠️', color: 'warning' },
  info: { emoji: 'ℹ️', color: 'good' },
};

function cooldownKey(message) {
  return `${message}`.slice(0, 120);
}

/**
 * Throttle identical messages: returns true when this message should be sent.
 */
function allowThrough(key) {
  const now = Date.now();
  const last = lastSentAt.get(key) || 0;
  if (now - last < COOLDOWN_MS) return false;
  lastSentAt.set(key, now);
  return true;
}

/**
 * Send a Slack alert.
 * @param {string} message - Alert text.
 * @param {'critical'|'warning'|'info'} [severity='warning']
 * @returns {Promise<boolean>} true if the webhook accepted it, false otherwise.
 */
async function sendSlackAlert(message, severity = 'warning') {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) return false;

  const { emoji, color } = SEVERITY_META[severity] || SEVERITY_META.warning;
  const key = cooldownKey(message);
  if (!allowThrough(key)) return false;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const payload = {
      text: `${emoji} M3DL Alert: ${message}`,
      attachments: [
        {
          color,
          fields: [
            { title: 'Environment', value: process.env.NODE_ENV || 'development', short: true },
            { title: 'Time', value: new Date().toISOString(), short: true },
            { title: 'Service', value: 'm3dl-backend', short: true },
            { title: 'Severity', value: severity, short: true },
          ],
        },
      ],
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    return res.ok;
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[alert] Slack notification failed: ${err.message}`);
    }
    return false;
  }
}

/**
 * Notification precondition helper — "are alerts even configured?"
 */
function alertsEnabled() {
  return Boolean(process.env.SLACK_WEBHOOK_URL);
}

module.exports = { sendSlackAlert, alertsEnabled };