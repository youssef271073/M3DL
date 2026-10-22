/**
 * Outbound e-mail service.
 *
 * Provider: Resend (https://resend.com) over its HTTP API - no extra
 * dependency needed, and the same key can be swapped for any other provider
 * later. Everything is driven by env vars:
 *
 *   RESEND_API_KEY / EMAIL_PROVIDER_API_KEY - the provider key
 *   EMAIL_FROM                          - the sender ("Name <mail@domain>")
 *   EMAIL_REPLY_TO                      - optional reply-to
 *
 * When no provider is configured the app keeps working: the verification code
 * is then shown on screen instead of being e-mailed.
 */

const API_KEY = process.env.RESEND_API_KEY || process.env.EMAIL_PROVIDER_API_KEY || null;
const FROM = process.env.EMAIL_FROM || 'معضل M3DL <onboarding@resend.dev>';
const REPLY_TO = process.env.EMAIL_REPLY_TO || null;

const isConfigured = () => Boolean(API_KEY);

const htmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Send one e-mail. Never throws - a failed e-mail must not break the request
 * that triggered it (the code is still shown on screen as a fallback).
 */
async function sendEmail({ to, subject, html, text }) {
  if (!isConfigured()) {
    return { sent: false, reason: 'no provider configured' };
  }
  try {
    const body = { from: FROM, to: [to], subject, html, text };
    if (REPLY_TO) body.reply_to = REPLY_TO;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[email] send failed:', res.status, JSON.stringify(data).slice(0, 200));
      return { sent: false, reason: `provider error ${res.status}`, data };
    }
    return { sent: true, id: data.id };
  } catch (err) {
    console.error('[email] send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

/** Verification / reset code e-mail (shared by both flows). */
async function sendCodeEmail({ to, code, title }) {
  const safeCode = htmlEscape(code);
  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#08101f;padding:24px;border-radius:16px">
      <h2 style="color:#fff;margin:0 0 8px;font-size:20px">${htmlEscape(title)}</h2>
      <p style="color:#cbd5e1;margin:0 0 16px;line-height:1.8">
        كود التأكيد بتاعك هو:
      </p>
      <div style="direction:ltr;text-align:center;font-size:30px;letter-spacing:8px;font-weight:800;color:#c8ff4d;background:#0f172a;border:1px solid rgba(200,255,77,.3);border-radius:12px;padding:16px">
        ${safeCode}
      </div>
      <p style="color:#94a3b8;margin:16px 0 0;font-size:13px;line-height:1.7">
        الكود صالح لمدة 10 دقايق. لو إنت مش اللي طلبته، تجاهل الرسالة.
      </p>
      <p style="color:#64748b;margin:12px 0 0;font-size:12px">منصة معضل (M3DL) — m3dlapp1@gmail.com</p>
    </div>`;
  const text = `${title}\nالكود: ${code}\nصالح لمدة 10 دقايق.`;
  return sendEmail({ to, subject: `${title} — معضل`, html, text });
}

module.exports = { isConfigured, sendEmail, sendCodeEmail, FROM };
