// Verify ioredis v6 + RESP2-mock — the exact API pattern the Socket.IO adapter uses.
const { Redis } = require('ioredis');

function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  const proto = Number(process.argv[2] || 2);
  console.log(`-- protocol ${proto} --`);
  const opts = { connectTimeout: 3000, protocol: proto };
  const pub = new Redis('redis://127.0.0.1:6379', opts);
  const pong = await pub.ping();
  console.log('PING ->', pong);
  await pub.set('k1', 'v1', 'EX', 60);
  console.log('GET k1 ->', await pub.get('k1'));

  const sub = new Redis('redis://127.0.0.1:6379', opts);
  const got = [];
  await sub.psubscribe('socket.io#/nsp#*');
  await sub.subscribe(['socket.io-request#/nsp#', 'socket.io-response#/nsp#']);
  await delay(300);
  sub.on('pmessageBuffer', (pat, ch, msg) => got.push(['pmessage', pat, ch, msg]));
  sub.on('messageBuffer', (ch, msg) => got.push(['message', ch, msg]));
  sub.on('error', (e) => console.error('SUB ERR', e.message));

  await pub.publish('socket.io#/nsp#room1', Buffer.from('{"a":1}'));
  await pub.publish('socket.io-request#/nsp#', Buffer.from('{"r":1}'));
  await delay(500);

  console.log('received ->', JSON.stringify(got).slice(0, 300));
  try { sub.quit(); } catch {}
  try { pub.quit(); } catch {}

  const ok = pong === 'PONG'
    && got.some((m) => m[0] === 'pmessage' && String(m[1]) === 'socket.io#/nsp#*' && String(m[3]) === '{"a":1}')
    && got.some((m) => m[0] === 'message' && String(m[1]) === 'socket.io-request#/nsp#' && String(m[2]) === '{"r":1}');
  console.log(ok ? `IOREDIS-V6 PROTOCOL-${proto} MOCK OK` : 'MOCK FAILED');
  process.exit(ok ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });