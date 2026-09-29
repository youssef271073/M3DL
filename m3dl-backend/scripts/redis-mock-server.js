#!/usr/bin/env node
/**
 * Minimal RESP (Redis wire protocol) pub/sub server — LOCAL TEST DOUBLE.
 *
 * Lets the M3DL multi-instance verification run on this machine WITHOUT
 * installing Redis / Docker / Memurai. It implements exactly the commands the
 * app uses at runtime:
 *
 *   Connection/handshake : PING AUTH SELECT HELLO CLIENT INFO ECHO QUIT
 *   Socket.IO adapter    : SUBSCRIBE UNSUBSCRIBE PSUBSCRIBE PUNSUBSCRIBE PUBLISH
 *   Cache basics         : SET GET DEL EXISTS EXPIRE TTL KEYS (string store)
 *
 * This is a TEST DOUBLE — it is NOT a production Redis. Real deployments MUST
 * use Upstash Redis or a managed/self-hosted real Redis (see DEPLOYMENT.md).
 *
 * Usage:
 *   node scripts/redis-mock-server.js [port]     (default 6379)
 */
const net = require('net');

const PORT = Number(process.argv[2] || process.env.MOCK_REDIS_PORT || 6379);

// ---------------------------------------------------------------------------
// Storage (string store with expiry)
// ---------------------------------------------------------------------------
const store = new Map(); // key -> { value: string, expiresAt: number|null }

function getValue(key) {
  const item = store.get(key);
  if (!item) return null;
  if (item.expiresAt && Date.now() > item.expiresAt) {
    store.delete(key);
    return null;
  }
  return item.value;
}

// ---------------------------------------------------------------------------
// Pub/sub registries
// ---------------------------------------------------------------------------
const channelSubs = new Map(); // channel -> Set<socket>
const patternSubs = new Map(); // pattern -> Set<socket>

function removeFrom(map, key, socket) {
  const set = map.get(key);
  if (!set) return;
  set.delete(socket);
  if (set.size === 0) map.delete(key);
}

function unsubscribeAll(socket) {
  for (const ch of [...channelSubs.keys()]) removeFrom(channelSubs, ch, socket);
  for (const p of [...patternSubs.keys()]) removeFrom(patternSubs, p, socket);
}

const toRegex = (pattern) => new RegExp(
  `^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*')}$`,
);

// ---------------------------------------------------------------------------
// RESP encoders (RESP3 on connect — matches modern ioredis ≥6 which sends
// `HELLO 3`; pub/sub acks and pushes use RESP3 `>` push frames; plain
// command replies keep the RESP2-compatible forms which are identical in 2/3)
// ---------------------------------------------------------------------------
const simple = (s) => `+${s}\r\n`;
const error = (s) => `-${s}\r\n`;
const integer = (n) => `:${n}\r\n`;
const bulk = (s) => {
  if (s === null || s === undefined) return '$-1\r\n';
  const str = String(s);
  return `$${Buffer.byteLength(str)}\r\n${str}\r\n`;
};
const array = (items) => `*${items.length}\r\n${items.map((it) =>
  it === null ? '$-1\r\n' : it.startsWith('+') && it.endsWith('\r\n') ? it : bulk(it)).join('')}`;
// RESP3 push frames (start with `>` instead of `*`); RESP2 uses plain arrays.
const push = (rxP, items) => `${rxP === 3 ? '>' : '*'}${items.length}\r\n${items.map((it) => bulk(it)).join('')}`;
const pubsubMessage = (rxP, channel, payload) => push(rxP, ['message', channel, payload]);
const pubsubPMessage = (rxP, pattern, channel, payload) => push(rxP, ['pmessage', pattern, channel, payload]);
const subAck = (rxP, kind, name, count) => push(rxP, [kind, name, String(count)]);
// RESP3 HELLO — MAP (%7); RESP2 HELLO — ARRAY (*7). ioredis reads `proto`.
const HELLO_FIELDS = () => [
  'server', bulk('redis'),
  'version', bulk('7.4.0'),
  'proto', null, // replaced by caller with :2 or :3
  'id', integer(1),
  'mode', bulk('standalone'),
  'role', bulk('master'),
  'modules', array([]),
];
const HELLO_MAP = (proto) => {
  const parts = HELLO_FIELDS();
  parts[5] = integer(proto);
  return `%7\r\n${parts.map((p) => typeof p === 'string' && p.endsWith('\r\n') ? p : bulk(p)).join('')}`;
};
const HELLO_ARRAY = (proto) => {
  const parts = HELLO_FIELDS();
  parts[5] = integer(proto);
  return `*7\r\n${parts.map((p) => typeof p === 'string' && p.endsWith('\r\n') ? p : bulk(p)).join('')}`;
};

// Global subscription count for ack replies (Redis returns total channels+patterns).
function totalSubs() { return channelSubs.size + patternSubs.size; }

// ---------------------------------------------------------------------------
// Command handling
// ---------------------------------------------------------------------------
function handleCommand(socket, cmd, reply) {
  const name = String(cmd[0]).toUpperCase();
  const args = cmd.slice(1);

  switch (name) {
    case 'PING': return reply(simple(args.length ? args[0] : 'PONG'));
    case 'ECHO': return reply(bulk(args[0] ?? ''));
    case 'AUTH': return reply(simple('OK'));
    case 'SELECT': return reply(simple('OK'));
    case 'HELLO': {
      // Negotiate per-connection protocol (ioredis ≥6 sends HELLO 2 or 3).
      socket.rxP = Number(args[0]) === 3 ? 3 : 2;
      return reply(socket.rxP === 3 ? HELLO_MAP(3) : HELLO_ARRAY(2));
    }
    case 'QUIT': reply(simple('OK')); return socket.end();
    case 'CLIENT': return reply(simple('OK')); // CLIENT SETINFO / SETNAME / SET ...
    case 'INFO': {
      const info = [
        '# Server', 'redis_version:7.4.0', 'redis_mode:standalone',
        'os:Windows (mock)', 'tcp_port:6379',
        '# Memory', 'used_memory:1024',
        '# Replication', 'role:master', 'connected_slaves:0', '',
      ].join('\r\n');
      return reply(bulk(info));
    }
    case 'SUBSCRIBE': {
      const rxP = socket.rxP || 2;
      for (const ch of args) {
        addChannelSub(socket, ch);
        reply(subAck(rxP, 'subscribe', ch, totalSubs()));
      }
      return;
    }
    case 'UNSUBSCRIBE': {
      const rxP = socket.rxP || 2;
      const channels = args.length ? args : [...channelSubs.keys()];
      for (const ch of channels) {
        removeFrom(channelSubs, ch, socket);
        reply(subAck(rxP, 'unsubscribe', ch, totalSubs()));
      }
      return;
    }
    case 'PSUBSCRIBE': {
      const rxP = socket.rxP || 2;
      for (const p of args) {
        addPatternSub(socket, p);
        reply(subAck(rxP, 'psubscribe', p, totalSubs()));
      }
      return;
    }
    case 'PUNSUBSCRIBE': {
      const rxP = socket.rxP || 2;
      const patterns = args.length ? args : [...patternSubs.keys()];
      for (const p of patterns) {
        removeFrom(patternSubs, p, socket);
        reply(subAck(rxP, 'punsubscribe', p, totalSubs()));
      }
      return;
    }
    case 'PUBLISH': {
      const channel = String(args[0]);
      const payload = Buffer.from(args[1] ?? '').toString('utf8');
      let receivers = 0;
      const exact = channelSubs.get(channel) || new Set();
      for (const sub of exact) {
        if (sub.writable) { sub.write(pubsubMessage(sub.rxP || 2, channel, payload)); receivers += 1; }
      }
      for (const [pattern, subs] of patternSubs) {
        let re = null;
        try { re = toRegex(pattern); } catch { /* invalid pattern */ }
        if (!re || !re.test(channel)) continue;
        for (const sub of subs) {
          if (sub.writable) { sub.write(pubsubPMessage(sub.rxP || 2, pattern, channel, payload)); receivers += 1; }
        }
      }
      return reply(integer(receivers));
    }
    // --- basic string-store commands (cache smoke path) ---
    case 'SET': {
      const key = String(args[0]);
      const val = Buffer.from(args[1] ?? '').toString('utf8');
      let expiresAt = null;
      for (let i = 2; i < args.length; i += 1) {
        const flag = String(args[i]).toUpperCase();
        if (flag === 'EX' && args[i + 1] !== undefined) {
          expiresAt = Date.now() + Number(args[i + 1]) * 1000; i += 1;
        } else if (flag === 'PX' && args[i + 1] !== undefined) {
          expiresAt = Date.now() + Number(args[i + 1]); i += 1;
        } else if (flag === 'EXAT' && args[i + 1] !== undefined) {
          expiresAt = Number(args[i + 1]) * 1000; i += 1;
        }
      }
      store.set(key, { value: val, expiresAt });
      return reply(simple('OK'));
    }
    case 'GET': return reply(bulk(getValue(String(args[0]))));
    case 'DEL': {
      let n = 0;
      for (const k of args) { if (store.delete(String(k))) n += 1; }
      return reply(integer(n));
    }
    case 'EXISTS': {
      let n = 0;
      for (const k of args) { if (getValue(String(k)) !== null) n += 1; }
      return reply(integer(n));
    }
    case 'EXPIRE': {
      const k = String(args[0]);
      if (!store.has(k)) return reply(integer(0));
      store.get(k).expiresAt = Date.now() + Number(args[1]) * 1000;
      return reply(integer(1));
    }
    case 'TTL': {
      const item = store.get(String(args[0]));
      if (!item) return reply(integer(-2));
      if (!item.expiresAt) return reply(integer(-1));
      return reply(integer(Math.max(0, Math.round((item.expiresAt - Date.now()) / 1000))));
    }
    case 'KEYS': {
      const pattern = String(args[0]);
      const keys = [...store.keys()].filter((k) => {
        if (pattern === '*') return true;
        try { return toRegex(pattern).test(k); } catch { return k === pattern; }
      });
      return reply(array(keys));
    }
    case 'COMMAND': return reply(array([])); // introspection — empty is safe
    default: return reply(error(`ERR unknown command '${name}' (mock)`));
  }
}

function addChannelSub(socket, channel) {
  if (!channelSubs.has(channel)) channelSubs.set(channel, new Set());
  channelSubs.get(channel).add(socket);
}

function addPatternSub(socket, pattern) {
  if (!patternSubs.has(pattern)) patternSubs.set(pattern, new Set());
  patternSubs.get(pattern).add(socket);
}

// ---------------------------------------------------------------------------
// RESP incremental parser (binary-safe — payloads may contain CRLF bytes)
// ---------------------------------------------------------------------------
class RespParser {
  constructor(onCommand) {
    this.buf = Buffer.alloc(0);
    this.onCommand = onCommand;
  }

  push(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    this._drain();
  }

  _drain() {
    for (;;) {
      const cmd = this._next();
      if (cmd === null) return;
      this.onCommand(cmd);
    }
  }

  /** Extract one full command (array) or a single inline line. Returns null when incomplete. */
  _next() {
    const firstCrlf = this._indexOfCrlf();
    if (firstCrlf < 0) return null;
    const headLine = this.buf.subarray(0, firstCrlf).toString('utf8').trim();

    // Inline command (e.g. "PING") — not wrapped in an array.
    if (!headLine.startsWith('*')) {
      this.buf = this.buf.subarray(firstCrlf + 2);
      return headLine.split(/\s+/).filter(Boolean);
    }

    const count = Number(headLine.slice(1));
    if (!Number.isInteger(count) || count < 0) {
      this.buf = this.buf.subarray(firstCrlf + 2);
      return ['mock_error'];
    }

    // We need the header line + count bulk strings.
    const cursor = { at: firstCrlf + 2 };
    const items = [];
    for (let i = 0; i < count; i += 1) {
      const lenLineEnd = this._indexOfCrlf(cursor.at);
      if (lenLineEnd < 0) return null;
      const lenLine = this.buf.subarray(cursor.at, lenLineEnd).toString('utf8').trim();
      if (!lenLine.startsWith('$')) {
        // Arrays of simple strings aren't expected from ioredis — bail out.
        return null;
      }
      const len = Number(lenLine.slice(1));
      const dataStart = lenLineEnd + 2;
      if (this.buf.length < dataStart + len + 2) return null; // payload not here yet
      const payload = this.buf.subarray(dataStart, dataStart + len).toString('utf8');
      items.push(payload);
      cursor.at = dataStart + len + 2; // skip payload + trailing CRLF
    }

    this.buf = this.buf.subarray(cursor.at);
    return items;
  }

  _indexOfCrlf(from = 0) {
    for (let i = from; i < this.buf.length - 1; i += 1) {
      if (this.buf[i] === 13 && this.buf[i + 1] === 10) return i;
    }
    return -1;
  }
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------
const server = net.createServer((socket) => {
  const parser = new RespParser((cmd) => {
    try {
      handleCommand(socket, cmd, (out) => {
        if (socket.writable) socket.write(out);
      });
    } catch (err) {
      if (socket.writable) socket.write(error(`ERR ${err.message}`));
    }
  });

  socket.on('data', (chunk) => parser.push(chunk));
  socket.on('close', () => unsubscribeAll(socket));
  socket.on('error', () => unsubscribeAll(socket));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🗄️  Mock Redis (RESP) listening on 127.0.0.1:${PORT} — TEST DOUBLE, not for production`);
});

process.on('SIGINT', () => server.close(() => process.exit(0)));