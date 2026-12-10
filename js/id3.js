// Minimal ID3v2 (2.2 / 2.3 / 2.4) reader: title, artist, album, cover art, unsynced lyrics.

function decodeText(bytes, enc) {
  try {
    if (enc === 0) return new TextDecoder('latin1').decode(bytes);
    if (enc === 1) return new TextDecoder('utf-16').decode(bytes);
    if (enc === 2) return new TextDecoder('utf-16be').decode(bytes);
    return new TextDecoder('utf-8').decode(bytes);
  } catch { return ''; }
}
const clean = (s) => s.replace(/\u0000+$/g, '').replace(/\u0000/g, ' / ').trim();

function findTerm(b, start, enc) {
  if (enc === 1 || enc === 2) {
    for (let i = start; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
  } else {
    for (let i = start; i < b.length; i++) if (b[i] === 0) return i;
  }
  return b.length;
}

function unsync(b) {
  const out = [];
  for (let i = 0; i < b.length; i++) { out.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0x00) i++; }
  return new Uint8Array(out);
}

export async function readTags(file) {
  const out = {};
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return out; // "ID3"
    const ver = head[3];
    const flags = head[5];
    const size = (head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9];
    let b = new Uint8Array(await file.slice(10, 10 + size).arrayBuffer());
    if (flags & 0x80 && ver < 4) b = unsync(b);
    let p = 0;
    if (flags & 0x40) { // extended header
      const ext = ver === 4 ? ((b[0] << 21) | (b[1] << 14) | (b[2] << 7) | b[3]) : ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) + 4;
      p = ext;
    }
    const idLen = ver === 2 ? 3 : 4;
    const hdrLen = ver === 2 ? 6 : 10;
    while (p + hdrLen < b.length) {
      const id = String.fromCharCode(...b.slice(p, p + idLen));
      if (!/^[A-Z0-9]+$/.test(id)) break;
      let fsize;
      if (ver === 2) fsize = (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5];
      else if (ver === 4) fsize = (b[p + 4] << 21) | (b[p + 5] << 14) | (b[p + 6] << 7) | b[p + 7];
      else fsize = ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0;
      const data = b.subarray(p + hdrLen, p + hdrLen + fsize);
      p += hdrLen + fsize;
      if (!fsize) continue;
      const enc = data[0];
      switch (id) {
        case 'TIT2': case 'TT2': out.title = clean(decodeText(data.subarray(1), enc)); break;
        case 'TPE1': case 'TP1': out.artist = clean(decodeText(data.subarray(1), enc)); break;
        case 'TALB': case 'TAL': out.album = clean(decodeText(data.subarray(1), enc)); break;
        case 'USLT': case 'ULT': {
          const descEnd = findTerm(data, 4, enc);
          const step = enc === 1 || enc === 2 ? 2 : 1;
          out.lyrics = decodeText(data.subarray(descEnd + step), enc).trim();
          break;
        }
        case 'APIC': case 'PIC': {
          if (out.picture) break;
          let q, mime;
          if (id === 'PIC') { const fmt = String.fromCharCode(...data.subarray(1, 4)); mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg'; q = 4; }
          else { const mEnd = findTerm(data, 1, 0); mime = decodeText(data.subarray(1, mEnd), 0) || 'image/jpeg'; q = mEnd + 1; }
          q += 1; // picture type
          const dEnd = findTerm(data, q, enc);
          q = dEnd + (enc === 1 || enc === 2 ? 2 : 1);
          if (!mime.includes('/')) mime = 'image/' + mime.toLowerCase();
          out.picture = new Blob([data.slice(q)], { type: mime });
          break;
        }
      }
    }
  } catch (e) { console.warn('ID3 parse failed', e); }
  return out;
}

/** "Artist - Title.mp3" → {artist, title} */
export function guessFromName(name) {
  const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.\-]+/, '').trim();
  const m = base.split(/\s+[-–—]\s+/);
  if (m.length >= 2) return { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() };
  return { title: base };
}

export function audioDuration(url) {
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => resolve(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => resolve(0);
    a.src = url;
    setTimeout(() => resolve(0), 8000);
  });
}
