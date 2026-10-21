/**
 * Sentry (GlitchTip) configuration.
 *
 * The DSN is a public project identifier - not a secret - so it can live in
 * the code as a default. Set SENTRY_DSN in the deployment env to point at a
 * different project (or to override this one).
 */
const SENTRY_DSN =
  process.env.SENTRY_DSN ||
  'https://0fb7948f29b1466289edfc15745eadfe@app.glitchtip.com/29035';

const SENTRY_ENABLED = Boolean(SENTRY_DSN);

module.exports = { SENTRY_DSN, SENTRY_ENABLED };
