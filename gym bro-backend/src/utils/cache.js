// Simple in-memory cache utility
const cache = new Map();

const set = (key, value, ttl = 300) => {
  const expiry = Date.now() + (ttl * 1000);
  cache.set(key, { value, expiry });
};

const get = (key) => {
  const item = cache.get(key);
  if (!item) return null;
  
  if (Date.now() > item.expiry) {
    cache.delete(key);
    return null;
  }
  
  return item.value;
};

const del = (key) => {
  cache.delete(key);
};

const clear = () => {
  cache.clear();
};

module.exports = {
  set,
  get,
  del,
  clear
};
