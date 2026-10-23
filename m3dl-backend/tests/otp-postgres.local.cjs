// Explicit opt-in, loopback-only database. Only creates/drops its own random schema.
// Never imports application config, .env, Supabase, or the server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');

async function main() {
  const url = new URL(process.env.LOCAL_OTP_DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Only loopback databases are allowed');
  const schema = `otp_review_${crypto.randomBytes(8).toString('hex')}`;
  url.searchParams.set('schema', schema);
  const clients = [0, 1].map(() => new PrismaClient({ datasources: { db: { url: url.toString() } }, log: [] }));
  let created = false;
  const mail = [];
  function service(prisma) {
    const sandbox = { module: { exports: {} }, Buffer, Date, process: { env: { NODE_ENV: 'production' } }, console: { error() {} },
      require(name) {
        if (name === 'crypto') return crypto;
        if (name === '../config/prisma') return prisma;
        if (name === './email.service') return { sendCodeEmail: async msg => { mail.push(msg); return { sent: true }; } };
        throw Error('Blocked import');
      } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/services/otp.service.js'), 'utf8'), sandbox);
    return sandbox.module.exports;
  }
  try {
    await clients[0].$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    await clients[0].$executeRawUnsafe(`CREATE TABLE "${schema}"."EmailVerificationOtp" (
      "id" TEXT PRIMARY KEY, "email" TEXT NOT NULL, "otpHash" TEXT NOT NULL,
      "expiresAt" TIMESTAMP(3) NOT NULL, "verified" BOOLEAN NOT NULL DEFAULT false,
      "attempts" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "userId" TEXT)`);
    const [a, b] = clients.map(service);
    const email = 'isolated@example.test';
    const issued = await Promise.all([a.issueCode({ email }), b.issueCode({ email })]);
    assert.equal(issued.filter(r => r.ok).length, 1);
    assert.equal(mail.length, 1);
    assert.equal(await clients[0].emailVerificationOtp.count({ where: { verified: false } }), 1);
    console.log('PASS real PostgreSQL: two clients, one issuance and active code');
    const verified = await Promise.all([a.verifyCode({ email, code: mail[0].code }), b.verifyCode({ email, code: mail[0].code })]);
    assert.equal(verified.filter(r => r.ok).length, 1);
    console.log('PASS real PostgreSQL: concurrent OTP consumption succeeds once');
    await a.issueCode({ email, purpose: 'password_reset' });
    const reset = await b.verifyCode({ email, code: mail.at(-1).code, purpose: 'password_reset', createResetToken: true });
    const consumed = await Promise.all([a.consumeResetToken(reset.resetToken), b.consumeResetToken(reset.resetToken)]);
    assert.equal(consumed.filter(Boolean).length, 1);
    console.log('PASS real PostgreSQL: reset token consumed once across clients');
    const attemptsEmail = 'attempts@example.test';
    await a.issueCode({ email: attemptsEmail });
    await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).verifyCode({ email: attemptsEmail, code: '000000' })));
    const record = await clients[0].emailVerificationOtp.findFirst({ where: { email: attemptsEmail } });
    assert.equal(record.attempts, 5);
    assert.equal((await a.verifyCode({ email: attemptsEmail, code: mail.at(-1).code })).ok, false);
    console.log('PASS real PostgreSQL: concurrent wrong attempts capped at five');
  } finally {
    if (created) await clients[0].$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await Promise.all(clients.map(client => client.$disconnect()));
  }
}
main().catch(err => { console.error('Local OTP integration failed:', err.name, err.code || 'check assertion/connection'); process.exitCode = 1; });
