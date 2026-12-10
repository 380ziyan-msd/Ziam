// Lyrics: LRC parsing + online lookup through LRCLIB (free, open lyrics database).

export function parseLRC(text) {
  if (!text) return null;
  const lines = [];
  let offset = 0;
  const off = text.match(/\[offset:\s*([+-]?\d+)\]/i);
  if (off) offset = +off[1] / 1000;
  for (const raw of text.split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!tags.length) continue;
    const words = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) {
      const time = +t[1] * 60 + parseFloat(t[2].replace(':', '.')) - offset;
      lines.push({ time, text: words });
    }
  }
  if (!lines.length) return null;
  return lines.sort((a, b) => a.time - b.time);
}

export function isSynced(text) { return /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(text || ''); }

export async function fetchLyrics({ title, artist, album, duration }) {
  const clean = (s) => String(s || '').replace(/\s*[\(\[](feat|ft|with|prod)[^\)\]]*[\)\]]/gi, '').replace(/\s*-\s*(remaster(ed)?|live|radio edit).*$/i, '').trim();
  const t = clean(title), a = clean(artist);
  if (!t) return null;
  const base = 'https://lrclib.net/api';
  try {
    const p = new URLSearchParams({ track_name: t, artist_name: a });
    if (album) p.set('album_name', album);
    if (duration && duration > 31) p.set('duration', Math.round(duration));
    const r = await fetch(`${base}/get?${p}`);
    if (r.ok) {
      const j = await r.json();
      const best = j.syncedLyrics || j.plainLyrics;
      if (best) return best;
    }
  } catch {}
  try {
    const r = await fetch(`${base}/search?${new URLSearchParams({ track_name: t, artist_name: a })}`);
    if (r.ok) {
      const arr = await r.json();
      const hit = arr.find((x) => x.syncedLyrics) || arr.find((x) => x.plainLyrics);
      if (hit) return hit.syncedLyrics || hit.plainLyrics;
    }
  } catch {}
  return null;
}
