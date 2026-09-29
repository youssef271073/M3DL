#!/usr/bin/env node
/**
 * Unit verification for Fixes #7 and #9 (pure logic — no server needed).
 */
const { sanitizeSenderName, validateActionUrl, validateAvatarUrl, sanitizeNotificationPayload } = require('../m3dl-backend/src/services/notification.service');
const { parsePagination } = require('../m3dl-backend/src/utils/pagination');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) pass++; else fail++;
  console.log(`${cond ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

console.log('== Fix #7: notification sanitization ==');
check('senderName strips HTML tags', sanitizeSenderName('<b>John</b>') === 'John', sanitizeSenderName('<b>John</b>'));
check('senderName strips script tags (script body becomes inert text)', !sanitizeSenderName('<script>alert(1)</script>John').includes('<script>'), sanitizeSenderName('<script>alert(1)</script>John'));
check('senderName empty → M3DL', sanitizeSenderName('<script></script>') === 'M3DL');
check('actionUrl javascript: rejected (throws)', (() => { try { validateActionUrl('javascript:alert(1)'); return false; } catch (e) { return e.statusCode === 400; } })());
check('actionUrl data: rejected', (() => { try { validateActionUrl('data:text/html,<script>'); return false; } catch (e) { return e.statusCode === 400; } })());
check('actionUrl https allowed', validateActionUrl('https://example.com/x') === 'https://example.com/x');
check('actionUrl relative internal allowed', validateActionUrl('owner-chat.html?conv=abc') === 'owner-chat.html?conv=abc');
check('avatarUrl supabase.co allowed', validateAvatarUrl('https://xxx.supabase.co/storage/a.png') === 'https://xxx.supabase.co/storage/a.png');
check('avatarUrl non-supabase rejected', (() => { try { validateAvatarUrl('https://evil.com/x.png'); return false; } catch (e) { return e.statusCode === 400; } })());
check('sanitizeNotificationPayload full', sanitizeNotificationPayload({ senderName: '<b>Bo</b>b', actionUrl: 'https://x.co', avatarUrl: null }).senderName === 'Bob');

console.log('\n== Fix #9: pagination caps ==');
check('default limit 50', parsePagination({}).limit === 50);
check('limit 999999 clamped to 200', parsePagination({ limit: 999999 }).limit === 200);
check('negative limit → 50', parsePagination({ limit: -5 }).limit === 50);
check('limit 0 → 50', parsePagination({ limit: 0 }).limit === 50);
check('invalid limit → 50', parsePagination({ limit: 'abc' }).limit === 50);
check('valid limit 100', parsePagination({ limit: 100 }).limit === 100);
check('page defaults 1', parsePagination({}).page === 1);
check('page positive', parsePagination({ page: 3 }).page === 3);
check('skip computed', parsePagination({ page: 2, limit: 50 }).skip === 50);

console.log(`\nResult: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);