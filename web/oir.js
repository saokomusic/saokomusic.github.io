// Huella de una canción, igual que en la app (ShazamSignatureGenerator.kt, basado en SongRec).
// Entra sonido mono a 16 000 Hz (números enteros de 16 bits) y sale el texto de la huella.
(() => {
  "use strict";
  const N = 2048, OUT = 1025, RING = 256, HANN = Float64Array.from({ length: N }, (_, i) => .5 * (1 - Math.cos(2 * Math.PI * (i + 1) / 2049)));
  const COS = new Float64Array(N / 2), SIN = new Float64Array(N / 2), REV = new Uint16Array(N);
  for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(-2 * Math.PI * i / N); SIN[i] = Math.sin(-2 * Math.PI * i / N); }
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 11; b++) if (i >> b & 1) r |= 1 << (10 - b); REV[i] = r; }
  const re = new Float64Array(N), im = new Float64Array(N);
  function fft(ring, pos, out) {
    for (let i = 0; i < N; i++) { re[REV[i]] = ring[(pos + i) % N] * HANN[i]; } im.fill(0);
    for (let len = 2; len <= N; len <<= 1) { const half = len >> 1, step = N / len; for (let i = 0; i < N; i += len) for (let k = 0; k < half; k++) { const u = i + k, v = u + half, c = COS[k * step], s = SIN[k * step], a = re[v] * c - im[v] * s, b = re[v] * s + im[v] * c; re[v] = re[u] - a; im[v] = im[u] - b; re[u] += a; im[u] += b; } }
    for (let i = 0; i < OUT; i++) out[i] = Math.max(1e-10, (re[i] * re[i] + im[i] * im[i]) / 131072);
  }
  const mod = (x) => (x % RING + RING) % RING, mag = (x) => Math.log(Math.max(1 / 64, x)) * 1477.3 + 6144;
  const NEAR = [-10, -7, -4, -3, 1, 2, 5, 8], FAR = [-53, -45, 165, 172, 179, 186, 193, 200, 214, 221, 228, 235, 242, 249];
  function crc32(d) { let c = -1; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; }

  window.saokoHuella = (pcm) => {
    const ring = new Float64Array(N), F = Array.from({ length: RING }, () => new Float64Array(OUT)), S = Array.from({ length: RING }, () => new Float64Array(OUT)), bands = [[], [], [], []];
    let rp = 0, fp = 0, sp = 0, wrote = 0, samples = 0, total = 0;
    for (let o = 0; o + 128 <= pcm.length; o += 128) {
      if (samples / 16000 >= 12 && total >= 255) break;
      samples += 128; for (let k = o; k < o + 128; k++) { ring[rp] = pcm[k]; rp = (rp + 1) % N; }
      const cur = F[fp]; fft(ring, rp, cur); fp = (fp + 1) % RING;
      const sf = Float64Array.from(cur); for (let p = 0; p < OUT - 2; p++) sf[p] = Math.max(sf[p], sf[p + 1], sf[p + 2]);
      for (let p = 0; p < OUT; p++) { let m = sf[p]; for (const d of [-1, -3, -6]) { const old = S[mod(sp + d)]; if (old[p] > m) m = old[p]; old[p] = m; } }
      S[sp].set(sf); sp = (sp + 1) % RING; if (++wrote < 47) continue;
      const f46 = F[mod(fp - 46)], s49 = S[mod(sp - 49)];
      for (let b = 10; b < OUT - 8; b++) {
        const v = f46[b]; if (v < 1 / 64 || v < s49[b]) continue;
        let m = 0; for (const d of NEAR) m = Math.max(m, s49[b + d]); if (v <= m) continue;
        for (const d of FAR) m = Math.max(m, S[mod(sp + d)][b - 1]); if (v <= m) continue;
        const p = mag(v), a = mag(f46[b - 1]), z = mag(f46[b + 1]), bin = b * 64 + (z - a) * 32 / (p * 2 - a - z), hz = bin * (8000 / 1024 / 64);
        const band = hz < 250 ? -1 : hz < 520 ? 0 : hz < 1450 ? 1 : hz < 3500 ? 2 : hz <= 5500 ? 3 : -1; if (band < 0) continue;
        bands[band].push([wrote - 46, Math.trunc(p), Math.trunc(bin)]); total++;
      }
    }
    const le = (x, n) => Array.from({ length: n }, (_, i) => x >>> (8 * i) & 255), body = [];
    bands.forEach((l, id) => { if (!l.length) return; const d = []; let prev = 0; for (const [t, m, b] of l) { if (t - prev >= 255) { d.push(255, ...le(t, 4)); prev = t; } d.push(t - prev, ...le(m, 2), ...le(b, 2)); prev = t; } body.push(...le(0x60030040 + id, 4), ...le(d.length, 4)); for (const x of d) body.push(x); while (body.length % 4) body.push(0); });
    const size = body.length + 8, all = Uint8Array.from([0xcafe2580, 0, size, 0x94119c00, 0, 0, 0, 3 << 27, 0, 0, Math.trunc(samples + 3840), (15 << 19) + 0x40000, 0x40000000, size].flatMap((x) => le(x, 4)).concat(body));
    all.set(le(crc32(all.subarray(8)), 4), 4);
    let t = ""; for (const x of all) t += String.fromCharCode(x); return "data:audio/vnd.shazam.sig;base64," + btoa(t);
  };
})();
