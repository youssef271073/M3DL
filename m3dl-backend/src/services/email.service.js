/**
 * Outbound e-mail service.
 *
 * Providers
 * ---------
 * 1) SMTP2GO (HTTP API) - the current primary. It can send from a regular,
 *    verified mailbox, so it works for every member before we own a domain.
 *      SMTP2GO_API_KEY   - the API key from smtp2go.com
 *      SMTP2GO_FROM      - the verified sender, e.g. "M3DL <no-reply@yourmail.com>"
 *      SMTP2GO_TIMEOUT   - optional, request timeout in ms (default 10000)
 *
 * 2) Resend - kept as a fallback, but ONLY when it is actually eligible to
 *    send to our members. The shared "onboarding@resend.dev" sandbox may only
 *    mail the account owner, so we skip Resend while it is the sender.
 *      RESEND_API_KEY / EMAIL_PROVIDER_API_KEY
 *      EMAIL_FROM
 *
 * Switch
 * ------
 * MAIL_PROVIDER = smtp2go | resend | auto (default "auto": SMTP2GO first,
 * then Resend when RESEND_SENDER_VERIFIED=true). Only a definite rejection
 * may fall through; ambiguous outcomes (timeouts, 5xx, malformed responses)
 * stop immediately. If none can send, the caller reports a failure and the user is asked
 * to try again - the code is NEVER returned to the client in production.
 */

const API_KEY = process.env.RESEND_API_KEY || process.env.EMAIL_PROVIDER_API_KEY || null;
const RESEND_FROM = process.env.EMAIL_FROM || 'معضل M3DL <onboarding@resend.dev>';
const REPLY_TO = process.env.EMAIL_REPLY_TO || null;

const SMTP2GO_KEY = process.env.SMTP2GO_API_KEY || null;
const SMTP2GO_FROM = process.env.SMTP2GO_FROM || null;
const configuredTimeout = Number(process.env.SMTP2GO_TIMEOUT || 10000);
const SMTP2GO_TIMEOUT = Number.isFinite(configuredTimeout) && configuredTimeout > 0
  ? Math.min(configuredTimeout, 10000) : 10000;
// Endpoint override (used by the tests; the default is the real API).
const SMTP2GO_API_URL = process.env.SMTP2GO_API_URL || 'https://api.smtp2go.com/v3/email/send';

const PROVIDER = String(process.env.MAIL_PROVIDER || 'auto').toLowerCase();

// Resend's shared sandbox may only mail the account owner -> not eligible
// for general sending, so it must not be used as a general fallback.
const resendIsSandbox = /@resend\.dev\s*>?\s*$/i.test(RESEND_FROM) || /<[^>]*@resend\.dev>/i.test(RESEND_FROM);

const smtp2goConfigured = Boolean(SMTP2GO_KEY && SMTP2GO_FROM);
const resendConfigured = Boolean(API_KEY);
const resendEligible = resendConfigured && !resendIsSandbox && process.env.RESEND_SENDER_VERIFIED === 'true';

const isConfigured = () => activeProviders().length > 0;

/** Which providers we are allowed to use with the current settings. */
function activeProviders() {
  if (PROVIDER === 'smtp2go') return smtp2goConfigured ? ['smtp2go'] : [];
  if (PROVIDER === 'resend') return resendEligible ? ['resend'] : [];
  const list = [];
  if (smtp2goConfigured) list.push('smtp2go');
  if (resendEligible) list.push('resend');
  return list;
}

const htmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The OTP e-mail template (M3DL look, dark theme, RTL). */
const codeTemplate = ({ code, title }) => `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#08101f;padding:24px;border-radius:16px">
      <h2 style="color:#fff;margin:0 0 6px;font-size:20px">${htmlEscape(title)}</h2>
      <p style="color:#cbd5e1;margin:0 0 16px;line-height:1.8">كود التأكيد بتاعك هو:</p>
      <div style="direction:ltr;text-align:center;font-size:30px;letter-spacing:8px;font-weight:800;color:#c8ff4d;background:#0f172a;border:1px solid rgba(200,255,77,.3);border-radius:12px;padding:16px">
        ${htmlEscape(code)}
      </div>
      <p style="color:#94a3b8;margin:16px 0 0;font-size:13px;line-height:1.7">
        الكود صالح لمدة 10 دقايق. لو إنت مش اللي طلبته، تجاهل الرسالة.
      </p>
      <p style="color:#64748b;margin:12px 0 0;font-size:12px">منصة معضل (M3DL) — m3dlapp1@gmail.com</p>
    </div>`;

/** SMTP2GO over its HTTP API. */
async function sendViaSmtp2go({ to, subject, html, text }) {
  try {
    const res = await fetch(SMTP2GO_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': SMTP2GO_KEY },
      body: JSON.stringify({
        sender: SMTP2GO_FROM,
        to: [to],
        subject,
        html_body: html,
        text_body: text,
      }),
      signal: AbortSignal.timeout(SMTP2GO_TIMEOUT),
    });

    const data = await res.json().catch(() => null);
    const result = data?.data;

    // SMTP2GO answers 200 even when the message was NOT accepted: the real
    // result is in data.failed / data.failures (e.g. an unverified sender or a
    // suppressed recipient). We must read the whole payload, not the status.
    const failed = result?.failed;
    const failures = result?.failures;
    const apiError = data?.error || result?.error;

    if (!res.ok || apiError || failed > 0 || (Array.isArray(failures) && failures.length > 0)) {
      // Provider text can echo message bodies/credentials. Log only our labels.
      console.error('[email] smtp2go send failed');
      const definiteRejection = (res.status >= 400 && res.status < 500) ||
        (res.ok && result?.succeeded === 0 && (failed > 0 || apiError));
      return { sent: false, provider: 'smtp2go', reason: 'provider rejected or unavailable', ambiguous: !definiteRejection };
    }
    if (result?.succeeded !== 1 || failed !== 0 ||
        (failures !== undefined && (!Array.isArray(failures) || failures.length > 0))) {
      return { sent: false, provider: 'smtp2go', reason: 'invalid provider response', ambiguous: true };
    }
    return { sent: true, provider: 'smtp2go', id: result.email_id || result.id || null };
  } catch (err) {
    const reason = err.name === 'TimeoutError' || err.name === 'AbortError' ? 'timeout' : 'network failure';
    console.error('[email] smtp2go send failed:', reason);
    return { sent: false, provider: 'smtp2go', reason, ambiguous: true };
  }
}

/** Resend over its HTTP API. */
async function sendViaResend({ to, subject, html, text }) {
  try {
    const body = { from: RESEND_FROM, to: [to], subject, html, text };
    if (REPLY_TO) body.reply_to = REPLY_TO;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(SMTP2GO_TIMEOUT),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      console.error('[email] resend send failed:', res.status);
      return { sent: false, provider: 'resend', reason: 'provider rejected or unavailable', ambiguous: res.status >= 500 };
    }
    if (typeof data?.id !== 'string' || !data.id) {
      return { sent: false, provider: 'resend', reason: 'invalid provider response', ambiguous: true };
    }
    return { sent: true, provider: 'resend', id: data.id };
  } catch (err) {
    const reason = err.name === 'TimeoutError' || err.name === 'AbortError' ? 'timeout' : 'network failure';
    console.error('[email] resend send failed:', reason);
    return { sent: false, provider: 'resend', reason, ambiguous: true };
  }
}

/**
 * Send one e-mail through the first provider that works.
 * Never throws and never leaks the code.
 */
async function sendEmail({ to, subject, html, text }) {
  const providers = activeProviders();
  if (!providers.length) {
    return { sent: false, reason: 'no eligible provider configured' };
  }
  const payload = { to, subject, html, text };
  let lastReason = 'all providers failed';
  for (const name of providers) {
    const result = name === 'smtp2go' ? await sendViaSmtp2go(payload) : await sendViaResend(payload);
    if (result.sent) return result;
    if (result.ambiguous) return result;
    lastReason = result.reason || lastReason;
  }
  return { sent: false, reason: lastReason };
}

/** Verification / reset code e-mail (shared by every code flow). */
async function sendCodeEmail({ to, code, title }) {
  const html = codeTemplate({ code, title });
  const text = `${title}\nالكود: ${code}\nصالح لمدة 10 دقايق.`;
  return sendEmail({ to, subject: `${title} — معضل`, html, text });
}

module.exports = {
  isConfigured,
  sendEmail,
  sendCodeEmail,
  activeProviders,
  smtp2goConfigured,
  resendConfigured,
  resendEligible,
};
