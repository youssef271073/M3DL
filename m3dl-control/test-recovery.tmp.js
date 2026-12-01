/** Unit test: TOTP recovery-code rotation semantics. */
const fs = require('fs');
const path = require('path');
const envText = fs.readFileSync(path.join(__dirname, '../m3dl-backend/.env'), 'utf8');
envText.split(/\r?\n/).forEach((line) => {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
});
process.env.CONTROL_SESSION_SECRET = process.env.CONTROL_SESSION_SECRET || 'local-control-secret-0123456789abcdef';

const totp = require('./api/_lib/totp');
const prisma = require('../m3dl-backend/src/config/prisma');
const { authenticator } = require('otplib');

let fails = 0;
const ck = (n, c, i) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}${i ? ' | ' + i : ''}`); if (!c) fails++; };

(async () => {
  const uid = 'unit-totp-' + Date.now();
  try {
    const { secret } = await totp.startEnroll(uid, 'unit@test');
    const code = authenticator.generate(secret);
    const rec1 = await totp.confirmEnroll(uid, code);
    ck('enroll returns10 codes', Array.isArray(rec1) && rec1.length === 10, String(rec1 && rec1.length));
    ck('remaining = 10', (await totp.remaining(uid)) === 10, String(await totp.remaining(uid)));

    const rec2 = await totp.regenerate(uid, authenticator.generate(secret));
    ck('rotate with TOTP -> fresh10', Array.isArray(rec2) && rec2.length === 10);
    ck('remaining still 10', (await totp.remaining(uid)) === 10);

    const oldDead = await totp.verifyCode(uid, rec1[0]);
    ck('OLD codes dead after rotate', oldDead.ok === false, JSON.stringify(oldDead));

    const useNew = await totp.verifyCode(uid, rec2[0]);
    ck('NEW recovery code works once', useNew.ok === true && useNew.usedRecovery === true, JSON.stringify(useNew));
    ck('remaining drops to 9', (await totp.remaining(uid)) === 9, String(await totp.remaining(uid)));

    const rec3 = await totp.regenerate(uid, authenticator.generate(secret));
    ck('rotate again -> fresh10', Array.isArray(rec3) && rec3.length === 10);

    const bad = await totp.regenerate(uid, '000000');
    ck('wrong code rejected', bad === false);
  } catch (e) {
    console.log('ERROR', e.message);
    fails++;
  } finally {
    await prisma.appSettings.deleteMany({ where: { key: { contains: 'unit-totp-' } } });
    await prisma.$disconnect();
    console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
    process.exit(fails === 0 ? 0 : 1);
  }
})();
