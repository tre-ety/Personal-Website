/* Lyrical: LRCLIB's proof of work (20 Dec 2026, backlog L11), run in workers so the lyrics keep moving meanwhile.
   LRCLIB asks a publisher to find a number (nonce) such that SHA-256 of prefix + nonce (as text) is below its target,
   compared byte by byte. Its token is then "prefix:nonce". Each worker tries start, start + step, start + 2 * step...
   SHA-256 is written out here because crypto.subtle answers one hash at a time and is far too slow for millions. */
const K = Int32Array.of(
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2);
const INIT = Int32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
const W = new Int32Array(64);

function compress(H, buf, off) {
  for (let i = 0; i < 16; i++) {
    const j = off + 4 * i;
    W[i] = (buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3];
  }
  for (let i = 16; i < 64; i++) {
    const a = W[i - 15], b = W[i - 2];
    const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
    const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
    W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
  }
  let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
  H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
}

// SHA-256 of the first `len` bytes of buf (buf has room for the padding), into H.
function sha256(buf, len, H) {
  H.set(INIT);
  const blocks = (len + 9 + 63) >> 6;
  buf.fill(0, len, blocks * 64);
  buf[len] = 0x80;
  const bits = len * 8;
  buf[blocks * 64 - 4] = bits >>> 24; buf[blocks * 64 - 3] = bits >>> 16; buf[blocks * 64 - 2] = bits >>> 8; buf[blocks * 64 - 1] = bits;
  for (let k = 0; k < blocks; k++) compress(H, buf, k * 64);
}

// Below the target, compared as 32 bytes (eight big-endian words).
function below(H, T) {
  for (let i = 0; i < 8; i++) {
    const h = H[i] >>> 0, t = T[i] >>> 0;
    if (h !== t) return h < t;
  }
  return false;
}

self.onmessage = (e) => {
  const { prefix, target, start = 0, step = 1, test } = e.data || {};
  const H = new Int32Array(8);
  const enc = new TextEncoder().encode(String(prefix));
  const buf = new Uint8Array(enc.length + 32 + 128);
  buf.set(enc);
  if (test !== undefined) {   // for the tests: the hash of prefix + test, as hex
    const d = new TextEncoder().encode(String(test));
    buf.set(d, enc.length);
    sha256(buf, enc.length + d.length, H);
    self.postMessage({ hex: [...H].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('') });
    return;
  }
  const hex = String(target || '').padEnd(64, '0').slice(0, 64);
  const T = new Int32Array(8);
  for (let i = 0; i < 8; i++) T[i] = parseInt(hex.slice(i * 8, i * 8 + 8), 16) | 0;
  let n = start, tried = 0;
  const t0 = Date.now();
  for (;;) {
    // the nonce's digits after the prefix
    let x = n, len = enc.length, digits = 0;
    do { digits++; x = Math.floor(x / 10); } while (x > 0);
    x = n;
    for (let k = digits - 1; k >= 0; k--) { buf[len + k] = 48 + (x % 10); x = Math.floor(x / 10); }
    len += digits;
    sha256(buf, len, H);
    if (below(H, T)) { self.postMessage({ nonce: n, tried: tried + 1, ms: Date.now() - t0 }); return; }
    n += step; tried++;
    if (tried % 200000 === 0) self.postMessage({ tried, ms: Date.now() - t0 });
  }
};
