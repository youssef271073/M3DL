// Generate the three chat notification sound files used by www/js/notification-sound.js
// (they were referenced but never shipped, causing 404s on notifications.html).
// Output: www/sounds/chat-default.wav, chat-pop.wav, chat-chime.wav
const fs = require('fs');
const path = require('path');

function wav(samples, rate) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write('WAVE', 8);
  bytes.write('fmt ', 12);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);           // PCM
  bytes.writeUInt16LE(1, 22);           // mono
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    bytes.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return bytes;
}

const RATE = 22050;

function tone({ freq, ms, decay, harmonics, tail }) {
  const n = Math.round((RATE * ms) / 1000);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.pow(1 - i / n, decay);
    let v = 0;
    harmonics.forEach(([mul, amp]) => {
      v += Math.sin(2 * Math.PI * freq * mul * t) * amp;
    });
    out[i] = v * env * 0.5;
  }
  // smooth fade-out tail to avoid clicks
  const fade = Math.min(n, Math.round(RATE * 0.02));
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[n - 1 - i] *= k;
  }
  if (tail) {
    const res = new Float32Array(n + tail);
    res.set(out);
    return res;
  }
  return out;
}

const outDir = path.join(__dirname, '..', 'www', 'sounds');
fs.mkdirSync(outDir, { recursive: true });

const files = {
  // Soft, classic notification "ding"
  'chat-default.wav': tone({
    freq: 880, ms: 420, decay: 3,
    harmonics: [[1, 1], [2, 0.35], [3, 0.12]],
  }),
  // Short, light "pop"
  'chat-pop.wav': tone({
    freq: 520, ms: 160, decay: 6,
    harmonics: [[1, 1], [1.5, 0.5]],
  }),
  // Two-note chime
  'chat-chime.wav': (() => {
    const a = tone({ freq: 740, ms: 300, decay: 3, harmonics: [[1, 1], [2, 0.3]] });
    const b = tone({ freq: 988, ms: 420, decay: 3, harmonics: [[1, 1], [2, 0.3]] });
    const out = new Float32Array(a.length + b.length);
    out.set(a);
    out.set(b, a.length);
    return out;
  })(),
};

for (const [name, samples] of Object.entries(files)) {
  const p = path.join(outDir, name);
  fs.writeFileSync(p, wav(samples, RATE));
  const st = fs.statSync(p);
  console.log('created', 'www/sounds/' + name, st.size, 'bytes');
}
