// Music sources: catalog search (songs / artists / albums via the public Apple Music
// catalog API, playable 30-second previews), charts, link detection + service embeds.
import { jsonp } from './util.js';

export const SERVICES = {
  spotify:    { name: 'Spotify',       color: '#1db954', glyph: 'S',  height: 452 },
  apple:      { name: 'Apple Music',   color: '#fa2d48', glyph: '♪',  height: 470 },
  youtube:    { name: 'YouTube Music', color: '#ff0033', glyph: '▶',  height: 420 },
  soundcloud: { name: 'SoundCloud',    color: '#ff5500', glyph: '☁',  height: 460 },
  deezer:     { name: 'Deezer',        color: '#a238ff', glyph: 'D',  height: 460 },
  tidal:      { name: 'Tidal',         color: '#111111', glyph: 'T',  height: 460 },
  audio:      { name: 'Audio link',    color: '#0a84ff', glyph: '♫',  height: 0 },
  web:        { name: 'Link',          color: '#636366', glyph: '↗',  height: 0 },
};

/** Links to hear the full song on each service. */
export function fullSongLinks(t) {
  const q = encodeURIComponent(`${t.artist || ''} ${t.title || ''}`.trim());
  return {
    apple: t.link || `https://music.apple.com/search?term=${q}`,
    spotify: `https://open.spotify.com/search/${q}`,
    youtube: `https://music.youtube.com/search?q=${q}`,
  };
}

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|webm|weba)(\?|#|$)/i;

export function parseLink(raw) {
  let url;
  try { url = new URL(String(raw).trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^www\.|^m\./, '');
  const path = url.pathname;
  let m;
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    m = path.match(/(?:\/intl-[a-z-]+)?\/(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
    if (m) return { service: 'spotify', kind: m[1], url: url.href, embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=ziam&theme=0` };
  }
  if (host === 'music.apple.com' || host === 'itunes.apple.com') {
    const kind = (path.match(/\/(playlist|album|song|artist|station)\//) || [])[1] || 'music';
    return { service: 'apple', kind, url: url.href, embed: `https://embed.music.apple.com${path}${url.search}` };
  }
  if (host === 'music.youtube.com' || host === 'youtube.com' || host === 'youtu.be') {
    const list = url.searchParams.get('list');
    const v = host === 'youtu.be' ? path.slice(1) : url.searchParams.get('v');
    if (list) return { service: 'youtube', kind: 'playlist', url: url.href, embed: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(list)}` };
    if (v) return { service: 'youtube', kind: 'track', url: url.href, embed: `https://www.youtube.com/embed/${encodeURIComponent(v)}` };
  }
  if (host === 'soundcloud.com' || host === 'on.soundcloud.com') {
    const kind = path.includes('/sets/') ? 'playlist' : 'track';
    return { service: 'soundcloud', kind, url: url.href, embed: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.href)}&color=%23ff5500&visual=true&show_comments=false` };
  }
  if (host === 'deezer.com') {
    m = path.match(/\/(playlist|album|track|artist)\/(\d+)/);
    if (m) return { service: 'deezer', kind: m[1], url: url.href, embed: `https://widget.deezer.com/widget/dark/${m[1]}/${m[2]}` };
  }
  if (host === 'tidal.com' || host === 'listen.tidal.com') {
    m = path.match(/\/(playlist|album|track|video)\/([A-Za-z0-9-]+)/);
    if (m) return { service: 'tidal', kind: m[1], url: url.href, embed: `https://embed.tidal.com/${m[1]}s/${m[2]}` };
  }
  if (AUDIO_EXT.test(path)) return { service: 'audio', kind: 'track', url: url.href };
  return { service: 'web', kind: 'link', url: url.href };
}

export async function linkInfo(link) {
  const u = encodeURIComponent(link.url);
  const tries = [];
  if (link.service === 'spotify') tries.push(`https://open.spotify.com/oembed?url=${u}`);
  if (link.service === 'soundcloud') tries.push(`https://soundcloud.com/oembed?format=json&url=${u}`);
  if (link.service === 'youtube') tries.push(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link.url.replace('music.youtube.com', 'www.youtube.com'))}`);
  tries.push(`https://noembed.com/embed?url=${u}`);
  for (const t of tries) {
    try { const r = await fetch(t); if (!r.ok) continue; const j = await r.json(); if (j?.title) return { title: j.title, thumb: j.thumbnail_url || '' }; } catch {}
  }
  return null;
}

/* ---------------- Catalog ---------------- */
export const COUNTRY = (() => {
  const loc = (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
  const m = loc.match(/-([A-Za-z]{2})$/);
  if (m) return m[1].toLowerCase();
  return { fr: 'fr', de: 'de', es: 'es', it: 'it', ja: 'jp', pt: 'br', nl: 'nl', ar: 'sa' }[loc.slice(0, 2)] || 'us';
})();

const memo = new Map();
async function api(url) {
  if (memo.has(url)) return memo.get(url);
  const p = (async () => {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(url, { signal: ctl.signal }); clearTimeout(to);
      if (!r.ok) throw 0; return await r.json();
    } catch { return jsonp(url, 7000); }
  })();
  p.then((j) => { if (!j?.resultCount && !j?.feed) memo.delete(url); }, () => {});
  memo.set(url, p); p.catch(() => memo.delete(url));
  if (memo.size > 300) memo.delete(memo.keys().next().value);
  return p;
}
/** Resize an Apple artwork URL (smaller = faster lists). */
export const sized = (u, px) => (u || '').replace(/\/\d+x\d+(bb)?\./, `/${px}x${px}bb.`).replace(/\/(\d+)x\1-000000-80-0-0\.jpg$/, `/${px}x${px}-000000-80-0-0.jpg`);
const big = (u, s = 600) => (u || '').replace(/\/\d+x\d+(bb)?\./, `/${s}x${s}bb.`);

export function mapSong(x) {
  return {
    id: 'it-' + x.trackId, kind: 'preview', title: x.trackName, artist: x.artistName, album: x.collectionName || '',
    url: x.previewUrl, art: big(x.artworkUrl100), duration: 30, fullDuration: (x.trackTimeMillis || 0) / 1000,
    link: x.trackViewUrl, artistId: x.artistId, collectionId: x.collectionId, genre: x.primaryGenreName, explicit: x.trackExplicitness === 'explicit',
    year: (x.releaseDate || '').slice(0, 4), source: 'Apple Music',
  };
}
const mapAlbum = (x) => ({ id: x.collectionId, title: x.collectionName, artist: x.artistName, artistId: x.artistId, art: big(x.artworkUrl100), count: x.trackCount, year: (x.releaseDate || '').slice(0, 4), genre: x.primaryGenreName });
const mapArtist = (x) => ({ id: x.artistId, name: x.artistName, genre: x.primaryGenreName || '' });

const base = 'https://itunes.apple.com';
const cc = () => `&country=${COUNTRY}`;

// Each Apple storefront has a slightly different catalog: search the user's own plus the
// biggest ones and merge, so (almost) every released song shows up.
const STORES = [...new Set([COUNTRY, COUNTRY === 'us' ? 'gb' : 'us'])];
const songKey = (t) => (t.title + '|' + t.artist).toLowerCase().replace(/\s*[([].*?[)\]]/g, '').replace(/[^a-z0-9|]+/g, '');
/* Deezer: same catalog as Spotify (all the labels), free, no key — JSONP */
const dzMemo = new Map();
function dz(path) {
  if (!dzMemo.has(path)) { const p = jsonp(`https://api.deezer.com${path}${path.includes('?') ? '&' : '?'}output=jsonp`, 6000); dzMemo.set(path, p); p.catch(() => dzMemo.delete(path)); }
  return dzMemo.get(path);
}
export function mapDeezer(x) {
  return {
    id: 'dz-' + x.id, kind: 'preview', title: x.title, artist: x.artist?.name || '', album: x.album?.title || '',
    url: x.preview, art: x.album?.cover_xl || x.album?.cover_big || '', duration: 30, fullDuration: x.duration || 0,
    link: x.link, explicit: !!x.explicit_lyrics, source: 'Deezer',
    artistId: x.artist?.id ? 'dz' + x.artist.id : undefined, collectionId: x.album?.id ? 'dz' + x.album.id : undefined,
  };
}
const mapDzAlbum = (x, artist) => ({ id: 'dz' + x.id, title: x.title, artist: x.artist?.name || artist || '', artistId: x.artist?.id ? 'dz' + x.artist.id : undefined, art: x.cover_xl || x.cover_big || '', count: x.nb_tracks, year: (x.release_date || '').slice(0, 4), genre: '' });
const mapDzArtist = (x) => ({ id: 'dz' + x.id, name: x.name, genre: '', pic: x.picture_xl || '' });
const isDz = (id) => String(id).startsWith('dz');
async function dzArtistPage(id) {
  const n = String(id).slice(2);
  const [a, top, al] = await Promise.all([dz(`/artist/${n}`), dz(`/artist/${n}/top?limit=40`), dz(`/artist/${n}/albums?limit=40`).catch(() => ({}))]);
  if (a.error) throw new Error('no artist');
  return {
    artist: mapDzArtist(a),
    songs: (top.data || []).filter((x) => x.preview).map(mapDeezer),
    albums: (al.data || []).filter((x) => x.record_type !== 'single' || (al.data || []).length < 6).map((x) => mapDzAlbum(x, a.name)),
  };
}
async function dzAlbumPage(id) {
  const d = await dz(`/album/${String(id).slice(2)}`);
  if (d.error) throw new Error('no album');
  const album = mapDzAlbum(d);
  return { album, songs: (d.tracks?.data || []).filter((x) => x.preview).map((x) => ({ ...mapDeezer({ ...x, album: d }), album: d.title })) };
}
export async function searchDeezer(term, limit = 25) {
  try { const d = await dz(`/search?q=${encodeURIComponent(term)}&limit=${limit}`); return (d.data || []).filter((x) => x.preview && x.readable !== false).map(mapDeezer); } catch { return []; }
}
function appleStore(term, limit, c) {
  return api(`${base}/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${c}`).then((d) => (d.results || []).filter((x) => x.previewUrl).map(mapSong)).catch(() => []);
}
/** Interleave several ranked lists, dropping duplicates (same title + artist). */
export function interleave(lists, limit) {
  const seen = new Set(), out = [];
  const n = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < n; i++) for (const l of lists) {
    const t = l[i]; if (!t) continue;
    const k = songKey(t); if (seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out.slice(0, limit);
}
/** Apple Music (several countries) + Deezer/Spotify catalog. `onPartial` gets results as each source answers. */
export async function searchSongs(term, limit = 30, onPartial) {
  const parts = [appleStore(term, limit, STORES[0]), searchDeezer(term, limit), ...STORES.slice(1).map((c) => appleStore(term, limit, c))];
  const got = parts.map(() => []);
  if (onPartial) parts.forEach((p, i) => p.then((l) => { got[i] = l; onPartial(interleave(got, limit)); }));
  return interleave(await Promise.all(parts), limit);
}
/** Quick search while typing: one Apple storefront + Deezer only. */
export async function quickSongs(term, limit = 10, onPartial) {
  const parts = [appleStore(term, limit, STORES[0]), searchDeezer(term, limit)];
  const got = [[], []];
  if (onPartial) parts.forEach((p, i) => p.then((l) => { got[i] = l; onPartial(interleave(got, limit)); }));
  return interleave(await Promise.all(parts), limit);
}
/** Artists while typing — Deezer, with real photos. */
export async function quickArtists(term, limit = 3) {
  try {
    const d = await dz(`/search/artist?q=${encodeURIComponent(term)}&limit=${limit}`);
    return (d.data || []).map((x) => ({ id: 'dz' + x.id, name: x.name, genre: '', pic: x.picture_xl || x.picture_big || '', fans: x.nb_fan || 0 }));
  } catch { return []; }
}
export { songKey };
export async function searchArtists(term, limit = 12) {
  let r = [];
  try { r = ((await api(`${base}/search?term=${encodeURIComponent(term)}&media=music&entity=musicArtist&limit=${limit}${cc()}`)).results || []).map(mapArtist); } catch {}
  if (r.length) return r;
  try { return ((await dz(`/search/artist?q=${encodeURIComponent(term)}&limit=${limit}`)).data || []).map(mapDzArtist); } catch { return []; }
}
export async function searchAlbums(term, limit = 16) {
  let r = [];
  try { r = ((await api(`${base}/search?term=${encodeURIComponent(term)}&media=music&entity=album&limit=${limit}${cc()}`)).results || []).map(mapAlbum); } catch {}
  if (r.length) return r;
  try { return ((await dz(`/search/album?q=${encodeURIComponent(term)}&limit=${limit}`)).data || []).map((x) => mapDzAlbum(x)); } catch { return []; }
}
export async function searchAll(term, onSongs) {
  const [songs, artists, albums] = await Promise.all([
    searchSongs(term, 40, onSongs).catch(() => []), searchArtists(term, 10).catch(() => []), searchAlbums(term, 14).catch(() => []),
  ]);
  return { songs, artists, albums };
}

const artistArtCache = new Map();
let artStore = {};
try { artStore = JSON.parse(localStorage.getItem('ziam.artistArt') || '{}'); } catch {}
const saveArt = () => { try { localStorage.setItem('ziam.artistArt', JSON.stringify(artStore)); } catch {} };
/** Artist picture: Apple's public API has none, so use their latest album cover. */
const fold = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function artistArt(id, name) {
  if (artStore[id]) return Promise.resolve(artStore[id]);
  if (!artistArtCache.has(id) && name) {
    artistArtCache.set(id, dz(`/search/artist?q=${encodeURIComponent(name)}&limit=3`).then((d) => {
      const x = (d.data || []).find((a) => fold(a.name) === fold(name));
      const u = x?.picture_xl && !/\/artist\/\//.test(x.picture_xl) ? x.picture_xl : '';
      if (u) { artStore[id] = u; saveArt(); return u; }
      artistArtCache.delete(id); return artistArt(id);
    }).catch(() => { artistArtCache.delete(id); return artistArt(id); }));
  }
  if (isDz(id) && !name) return dz(`/artist/${String(id).slice(2)}`).then((a) => { const u = a.picture_xl || ''; if (u) { artStore[id] = u; saveArt(); } return u; }).catch(() => '');
  if (!artistArtCache.has(id)) {
    artistArtCache.set(id, api(`${base}/lookup?id=${id}&entity=album&limit=1${cc()}`).then((d) => {
      const u = big((d.results || []).find((x) => x.wrapperType === 'collection')?.artworkUrl100, 400);
      if (u) { artStore[id] = u; saveArt(); }
      return u;
    }).catch(() => ''));
  }
  return artistArtCache.get(id);
}
export async function artistPage(id) {
  if (isDz(id)) return dzArtistPage(id);
  const [s, a] = await Promise.all([
    api(`${base}/lookup?id=${id}&entity=song&limit=40${cc()}`),
    api(`${base}/lookup?id=${id}&entity=album&limit=30${cc()}`),
  ]);
  const info = (s.results || []).find((x) => x.wrapperType === 'artist') || {};
  return {
    artist: mapArtist(info),
    songs: (s.results || []).filter((x) => x.wrapperType === 'track' && x.previewUrl).map(mapSong),
    albums: (a.results || []).filter((x) => x.wrapperType === 'collection').map(mapAlbum),
  };
}
export async function albumPage(id) {
  if (isDz(id)) return dzAlbumPage(id);
  const d = await api(`${base}/lookup?id=${id}&entity=song${cc()}`);
  const info = (d.results || []).find((x) => x.wrapperType === 'collection');
  return { album: info ? mapAlbum(info) : null, songs: (d.results || []).filter((x) => x.wrapperType === 'track' && x.previewUrl).map(mapSong) };
}
/** Last saved charts (any age) — shown instantly while fresh ones load. */
export function cachedCharts() { try { return JSON.parse(localStorage.getItem('ziam.charts.' + COUNTRY) || 'null')?.songs || null; } catch { return null; } }
export async function topCharts(limit = 25, fresh = false) {
  const key = 'ziam.charts.' + COUNTRY;
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (!fresh && c && Date.now() - c.at < 6 * 3600e3 && c.songs?.length) return c.songs;
  } catch {}
  let songs = [];
  try {
    const j = await api(`${base}/${COUNTRY}/rss/topsongs/limit=${limit}/json`);
    const ids = (j.feed?.entry || []).map((e) => e.id?.attributes?.['im:id']).filter(Boolean);
    if (ids.length) {
      const d = await api(`${base}/lookup?id=${ids.join(',')}${cc()}`);
      const byId = new Map((d.results || []).filter((x) => x.previewUrl).map((x) => [String(x.trackId), mapSong(x)]));
      songs = ids.map((id) => byId.get(String(id))).filter(Boolean);
    }
  } catch {}
  if (!songs.length) songs = await searchSongs('top hits ' + new Date().getFullYear(), limit);
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), songs })); } catch {}
  return songs;
}

/* ============================================================
   VIRAL — TikTok's most-used sounds (Deezer editors' "TikTok Hits" playlists, kept up to date)
   Viral tracks play their best 30-second part (the hook) with every Sound Lab effect.
   ============================================================ */
const VIRAL_LISTS = {
  fr: [1082651151, 4403076402, 7191822984], be: [1082651151, 4403076402], ch: [1082651151, 4403076402],
  de: [8740958602, 4403076402], at: [8740958602, 4403076402], br: [1403652247, 4403076402],
  mx: [7560269622, 4403076402], ar: [7560269622, 4403076402], co: [7560269622, 4403076402], es: [7560269622, 4403076402],
};
const viralIds = () => VIRAL_LISTS[COUNTRY] || [4403076402, 1082651151];
export function mapViral(x) { return { ...mapDeezer(x), id: 'vr-' + x.id, viral: true, rank: x.rank || 0 }; }
let viralMem = null;
/** The current viral pool (cached 6 h). */
export async function viralPool(fresh = false) {
  const key = 'ziam.viral.' + COUNTRY;
  if (!fresh && viralMem) return viralMem;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (!fresh && c && Date.now() - c.at < 6 * 3600e3 && c.songs?.length) return (viralMem = c.songs); } catch {}
  const lists = await Promise.all(viralIds().map((id) => dz(`/playlist/${id}/tracks?limit=100`).then((d) => (d.data || []).filter((x) => x.preview && x.readable !== false).map(mapViral)).catch(() => [])));
  const songs = interleave(lists, 160);
  if (songs.length) { viralMem = songs; try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), songs })); } catch {} }
  return songs.length ? songs : (viralMem || []);
}
export function cachedViral() { try { return JSON.parse(localStorage.getItem('ziam.viral.' + COUNTRY) || 'null')?.songs || null; } catch { return null; } }
/** Viral search: sounds from the TikTok pool first, then only the most-played matching tracks (never the long tail). */
export async function searchViral(q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  const pool = await viralPool().catch(() => []);
  const hits = words.length ? pool.filter((t) => { const h = fold(t.title + ' ' + t.artist); return words.every((w) => h.includes(w)); }) : pool;
  let more = [];
  if (words.length) {
    try {
      const d = await dz(`/search?q=${encodeURIComponent(q)}&order=RANKING&limit=50`);
      more = (d.data || []).filter((x) => x.preview && x.readable !== false && (x.rank || 0) >= 350000).sort((a, b) => b.rank - a.rank).map(mapViral);
    } catch {}
  }
  return interleave([[...hits, ...more]], 40);
}

/* ============================================================
   RECOMMENDATIONS — radios of the artists you play most
   ============================================================ */
export async function recommendFor(artists, exclude = new Set(), limit = 20) {
  const ids = (await Promise.all(artists.slice(0, 4).map((n) => dz(`/search/artist?q=${encodeURIComponent(n)}&limit=1`).then((d) => d.data?.[0]?.id).catch(() => null)))).filter(Boolean);
  const lists = await Promise.all(ids.map((id) => dz(`/artist/${id}/radio?limit=30`).then((d) => (d.data || []).filter((x) => x.preview && x.readable !== false).map(mapDeezer)).catch(() => [])));
  return interleave(lists, 120).filter((t) => !exclude.has(songKey(t))).slice(0, limit);
}

/* ============================================================
   IMPORT a Spotify / Deezer playlist or album: its songs become real Ziam songs (full length)
   ============================================================ */
const unJina = async (url) => {
  const r = await fetch('https://r.jina.ai/' + url, { headers: { 'X-Return-Format': 'html' } });
  if (!r.ok) throw new Error('read');
  return r.text();
};
export async function readPlaylist(link) {
  if (link.service === 'deezer' && /playlist|album/.test(link.kind)) {
    const id = (link.url.match(/\/(playlist|album)\/(\d+)/) || [])[2];
    const d = await dz(`/${link.kind}/${id}`);
    if (d.error) throw new Error('deezer');
    const tracks = await dz(`/${link.kind}/${id}/tracks?limit=500`).then((x) => x.data || []).catch(() => d.tracks?.data || []);
    return { name: d.title, cover: d.picture_xl || d.cover_xl || '', songs: tracks.filter((x) => x.readable !== false).map((x) => ({ ...mapDeezer({ ...x, album: x.album || (link.kind === 'album' ? d : undefined) }), url: null, duration: x.duration || 0 })) };
  }
  if (link.service === 'spotify' && /playlist|album/.test(link.kind)) {
    const id = (link.url.match(/\/(playlist|album)\/([A-Za-z0-9]+)/) || [])[2];
    const html = await unJina(`https://open.spotify.com/embed/${link.kind}/${id}`);
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    const e = m && JSON.parse(m[1]).props?.pageProps?.state?.data?.entity;
    if (!e?.trackList?.length) throw new Error('spotify');
    const cover = e.coverArt?.sources?.sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || '';
    return {
      name: e.name || e.title, cover,
      songs: e.trackList.filter((x) => x.isPlayable !== false).map((x) => {
        const sid = (x.uri || '').split(':').pop() || Math.random().toString(36).slice(2);
        const dur = Math.round((x.duration || 0) / 1000);
        return { id: 'sp-' + sid, kind: 'preview', title: x.title, artist: (x.subtitle || '').replace(/ /g, ' '), album: link.kind === 'album' ? (e.name || '') : '', url: null, art: cover, duration: dur, fullDuration: dur, explicit: !!x.isExplicit, source: 'Spotify', link: 'https://open.spotify.com/track/' + sid };
      }),
    };
  }
  throw new Error('unsupported');
}
/** Find the real album cover of an imported song (Deezer, by title + artist). */
export async function coverFor(t) {
  try {
    const q = `artist:"${(t.artist || '').split(/,|&/)[0].trim()}" track:"${t.title.replace(/\s*[([].*?[)\]]/g, '').trim()}"`;
    const d = await dz(`/search?q=${encodeURIComponent(q)}&limit=1`);
    const x = d.data?.[0];
    return x ? { art: x.album?.cover_xl || x.album?.cover_big || '', album: x.album?.title || '' } : null;
  } catch { return null; }
}
