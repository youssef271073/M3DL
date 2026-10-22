/**
 * Outbound e-mail service.
 *
 * Two providers, tried in order:
 *
 *   1) SMTP  — any SMTP provider (Brevo, SMTP2GO, ...). It sends from a
 *      verified mailbox of yours, so it works for EVERY user without owning a
 *      domain yet. Configured with:
 *        SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE
 *        (and optionally SMTP_FROM to override the sender name/address)
 *
 *   2) Resend — used when no SMTP is configured, or when SMTP fails. Once a
 *      domain is verified there it becomes the better option (better
 *      deliverability, real sender address):
 *        RESEND_API_KEY / EMAIL_PROVIDER_API_KEY, EMAIL_FROM
 *
 * If both fail, the caller falls back to showing the code on screen so nobody
 * is ever locked out of their account.
 */

const nodemailer = require('nodemailer');

const API_KEY = process.env.RESEND_API_KEY || process.env.EMAIL_PROVIDER_API_KEY || null;
const RESEND_FROM = process.env.EMAIL_FROM || 'معضل M3DL <onboarding@resend.dev>';
const REPLY_TO = process.env.EMAIL_REPLY_TO || null;

const SMTP_HOST = process.env.SMTP_HOST || null;
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = process.env.SMTP_USER || null;
const SMTP_PASS = process.env.SMTP_PASS || null;
const SMTP_SECURE = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || SMTP_PORT === 465;
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER || null;

const smtpConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS && SMTP_FROM);
const resendConfigured = Boolean(API_KEY);
const isConfigured = () => smtpConfigured || resendConfigured;

let smtpTransport = null;
function getSmtpTransport() {
  if (smtpTransport) return smtpTransport;
  smtpTransport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return smtpTransport;
}

const htmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const codeTemplate = ({ code, title }) => `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#08101f;padding:24px;border-radius:16px">
      <h2 style="color:#fff;margin:0 0 8px;font-size:20px">${htmlEscape(title)}</h2>
      <p style="color:#cbd5e1;margin:0 0 16px;line-height:1.8">كود التأكيد بتاعك هو:</p>
      <div style="direction:ltr;text-align:center;font-size:30px;letter-spacing:8px;font-weight:800;color:#c8ff4d;background:#0f172a;border:1px solid rgba(200,255,77,.3);border-radius:12px;padding:16px">
        ${htmlEscape(code)}
      </div>
      <p style="color:#94a3b8;margin:16px 0 0;font-size:13px;line-height:1.7">
        الكود صالح لمدة 10 دقايق. لو إنت مش اللي طلبته، تجاهل الرسالة.
      </p>
      <p style="color:#64748b;margin:12px 0 0;font-size:12px">منصة معضل (M3DL) — m3dlapp1@gmail.com</p>
    </div>`;

/** Send through the SMTP provider. */
async function sendViaSmtp({ to, subject, html, text }) {
  try {
    const info = await getSmtpTransport().sendMail({
      from: SMTP_FROM,
      to,
      subject,
      html,
      text,
      replyTo: REPLY_TO || undefined,
    });
    return { sent: true, provider: 'smtp', id: info && info.messageId };
  } catch (err) {
    console.error('[email] smtp send failed:', err.message);
    return { sent: false, provider: 'smtp', reason: err.message };
  }
}

/** Send through the Resend HTTP API. */
async function sendViaResend({ to, subject, html, text }) {
  try {
    const body = { from: RESEND_FROM, to: [to], subject, html, text };
    if (REPLY_TO) body.reply_to = REPLY_TO;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[email] resend send failed:', res.status, JSON.stringify(data).slice(0, 200));
      return { sent: false, provider: 'resend', reason: `provider error ${res.status}`, data };
    }
    return { sent: true, provider: 'resend', id: data.id };
  } catch (err) {
    console.error('[email] resend send failed:', err.message);
    return { sent: false, provider: 'resend', reason: err.message };
  }
}

/**
 * Send one e-mail. Never throws - a failed e-mail must not break the request
 * that triggered it (the code is still shown on screen as a fallback).
 */
async function sendEmail({ to, subject, html, text }) {
  if (!isConfigured()) {
    return { sent: false, reason: 'no provider configured' };
  }
  const payload = { to, subject, html, text };

  if (smtpConfigured) {
    const smtp = await sendViaSmtp(payload);
    if (smtp.sent) return smtp;
  }
  if (resendConfigured) {
    const resend = await sendViaResend(payload);
    if (resend.sent) return resend;
  }
  return { sent: false, reason: 'all providers failed' };
}

/** Verification / reset code e-mail (shared by both flows). */
async function sendCodeEmail({ to, code, title }) {
  const html = codeTemplate({ code, title });
  const text = `${title}\nالكود: ${code}\nصالح لمدة 10 دقايق.`;
  return sendEmail({ to, subject: `${title} — معضل`, html, text });
}

module.exports = { isConfigured, sendEmail, sendCodeEmail, smtpConfigured, resendConfigured };
