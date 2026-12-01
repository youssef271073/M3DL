// Minimal JSON response helpers for the Control API.
function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
function ok(res, data, message, status) {
  json(res, status || 200, { success: true, message: message || 'OK', data: data === undefined ? null : data });
}
function fail(res, status, message, code) {
  json(res, status, { success: false, message, code: code || undefined, data: null });
}
// Parse a JSON body with a size guard.
function readBody(req) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) {
        req.destroy();
        resolve(null);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}
// Cookie helpers (control session lives in an httpOnly cookie).
function parseCookies(req) {
  const out = {};
  const raw = req.headers && req.headers.cookie;
  if (!raw) return out;
  raw.split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > -1) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function serializeCookie(name, value, opts) {
  const o = Object.assign({ Path: '/', HttpOnly: true, SameSite: 'Lax', Secure: true }, opts || {});
  let s = `${name}=${encodeURIComponent(value)}`;
  Object.keys(o).forEach((k) => {
    if (o[k] === false) return;
    if (k === 'Max-Age') s += `; Max-Age=${o[k]}`;
    else s += `; ${k}${o[k] === true ? '' : '=' + o[k]}`;
  });
  return s;
}
module.exports = { json, ok, fail, readBody, parseCookies, serializeCookie };
