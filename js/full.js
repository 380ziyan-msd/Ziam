// Ziam — full-length songs.
// Finds the official full version of a catalog song on YouTube and plays it in
// YouTube's official embedded player (legal, free, every song on YouTube).
// The YouTube player's audio is sealed inside its iframe, so Sound Lab effects
// can't touch it — full songs play clean, previews/imported files get the FX.

const MIRRORS = [
  'https://api.piped.private.coffee',
  'https://pipedapi.ducks.party',
  'https://api.piped.projectsegfau.lt',
  'https://pipedapi.in.projectsegfau.lt',
];
const CACHE_KEY = 'ziam.yt';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch {}
const saveCache = () => { try { const k = Object.keys(cache); if (k.length > 800) for (const x of k.slice(0, 200)) delete cache[x]; localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {} };

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9Ѐ-ӿ؀-ۿ぀-ヿ一-鿿가-힯 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const mainTitle = (t) => norm((t || '').replace(/\s*[([].*?[)\]]\s*/g, ' ').replace(/\s-\s.*$/, ''));
const firstArtist = (a) => norm((a || '').split(/,|&| x | feat\.?| ft\.?| et | and /i)[0]);
const BAD = ['live', 'remix', 'sped up', 'slowed', 'nightcore', 'reverb', '8d', 'cover', 'karaoke', 'instrumental', 'extended', 'acoustic', 'mashup', 'tiktok', 'bass boosted', 'reaction', 'concert', 'loop', '1 hour', 'planete rap', 'planeterap', 'live at', 'en live', 'session', 'performance', 'skyrock', 'tiny desk', 'a colors show', 'radio', 'studio live', 'medley'];

// covers / karaoke tracks: never the original, wherever the word appears (title or channel)
const FAKE = ['karaoke', 'originally performed', 'originally by', 'in the style of', 'made famous', 'tribute', 'sunfly', 'zzang', 'backing track', 'instrumental', 'piano version', 'lullab', 'for babies', 'cover version', 'vocal version', 'sing along', 'singalong'];
function score(c, t) {
  const ct = norm(c.title), up = norm(c.uploader), mt = mainTitle(t.title), fa = firstArtist(t.artist), orig = norm(t.title);
  let s = 0;
  if (mt && ct.includes(mt)) s += 40;
  else if (mt && mt.split(' ').every((w) => ct.includes(w))) s += 25;
  else return -100;
  if (fa && (up.includes(fa) || ct.includes(fa))) s += 25;
  if (/ topic$/.test(up) || c.music) s += 12;
  // a "Topic" channel of someone else is a cover
  if (/ topic$/.test(up) && fa && !up.includes(fa)) s -= 45;
  for (const b of FAKE) if ((ct.includes(b) || up.includes(b)) && !orig.includes(b)) { s -= 120; break; }
  const d = t.fullDuration ? Math.abs((c.duration || 0) - t.fullDuration) : 99;
  if (t.fullDuration) s += d <= 3 ? 35 : d <= 8 ? 24 : d <= 15 ? 8 : d <= 30 ? -10 : -40;
  for (const b of BAD) if (ct.includes(b) && !orig.includes(b)) s -= 40;
  if (/lyrics|paroles|letra|testo/.test(ct)) s -= 6;
  if (/official audio|audio officiel|audio oficial/.test(ct)) s += 8;
  if (/official (music )?video|clip officiel/.test(ct)) s -= 4;
  return s;
}

// Ask every mirror at once and keep the first good answer (they're public and often slow or down).
// mirrors that failed are skipped for 6 h (remembered across visits) — only the working ones get asked
const DEAD_TTL = 6 * 3600e3;
const dead = new Map(Object.entries((() => { try { return JSON.parse(localStorage.getItem('ziam.deadMirrors') || '{}'); } catch { return {}; } })()));
const saveDead = () => { try { localStorage.setItem('ziam.deadMirrors', JSON.stringify(Object.fromEntries(dead))); } catch {} };
const mapItems = (j, filter) => (j.items || []).filter((x) => x.type === 'stream' && x.url).map((x) => ({
  id: (x.url.match(/[?&]v=([\w-]{11})/) || [])[1], title: x.title, uploader: x.uploaderName, duration: x.duration, music: filter === 'music_songs',
})).filter((x) => x.id);
const searchMemo = new Map();
function mirrorSearch(q, filter) {
  const key = filter + '|' + q;
  if (searchMemo.has(key)) return searchMemo.get(key);
  const live = MIRRORS.filter((m) => !(Date.now() - (dead.get(m) || 0) < DEAD_TTL));
  const ctls = [];
  const p = Promise.any((live.length ? live : MIRRORS).map(async (m) => {
    const ctl = new AbortController(); ctls.push(ctl);
    const to = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`${m}/search?q=${encodeURIComponent(q)}&filter=${filter}`, { signal: ctl.signal });
      if (!r.ok) throw 0;
      const items = mapItems(await r.json(), filter);
      if (!items.length) throw 0;
      if (dead.delete(m)) saveDead(); return items;
    } catch (e) { if (!ctl.signal.aborted && e instanceof TypeError) { dead.set(m, Date.now()); saveDead(); } throw e; } finally { clearTimeout(to); }
  })).then((items) => { ctls.forEach((c) => c.abort()); return items; }).catch(() => { searchMemo.delete(key); return []; });
  searchMemo.set(key, p);
  if (searchMemo.size > 200) searchMemo.delete(searchMemo.keys().next().value);
  return p;
}
const isoDur = (s) => { const m = (s || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
async function apiSearch(q, key) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error('key');
  const j = await r.json();
  const items = (j.items || []).map((x) => ({ id: x.id.videoId, title: x.snippet.title, uploader: x.snippet.channelTitle }));
  if (!items.length) return [];
  const d = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${items.map((x) => x.id).join(',')}&key=${encodeURIComponent(key)}`).then((r) => r.json()).catch(() => ({}));
  const dur = new Map((d.items || []).map((x) => [x.id, isoDur(x.contentDetails?.duration)]));
  return items.map((x) => ({ ...x, duration: dur.get(x.id) || 0 }));
}

/** Songs straight from YouTube Music — full length, catches everything the Apple catalog misses. */
export async function searchYT(q, limit = 12) {
  const items = await mirrorSearch(q, 'music_songs');
  return items.slice(0, limit).map((x) => ({
    id: 'yt-' + x.id, kind: 'yt', ytId: x.id, title: x.title, artist: (x.uploader || '').replace(/ - Topic$/, ''), album: '',
    art: `https://i.ytimg.com/vi/${x.id}/hqdefault.jpg`, duration: x.duration || 0, fullDuration: x.duration || 0, source: 'YouTube Music',
  }));
}

const pending = new Map();
/** Ranked YouTube video ids for a track's full version (cached). */
export function findFull(t, key) {
  const k = t.id;
  if (cache[k]?.length) return Promise.resolve(cache[k]);
  if (pending.has(k)) return pending.get(k);
  const p = (async () => {
    const q = `${(t.artist || '').split(/,|&/)[0]} ${t.title.replace(/\s*\(feat[^)]*\)/i, '')}`;
    const rank = (cands) => { const seen = new Set(); return cands.map((c) => ({ id: c.id, s: score(c, t) })).filter((c) => c.s >= 40 && !seen.has(c.id) && seen.add(c.id)).sort((x, y) => y.s - x.s); };
    let ranked = [];
    if (key) { try { ranked = rank(await apiSearch(q, key)); } catch {} }
    if (!ranked.length) {
      // YouTube Music songs usually answer with the official audio: start with it, and only
      // wait for the general video search when it found nothing convincing
      const songsP = mirrorSearch(q, 'music_songs'), vidsP = mirrorSearch(q, 'videos');
      ranked = rank(await songsP);
      if (!ranked.length || ranked[0].s < 80) ranked = rank([...(await songsP), ...(await vidsP)]);
      if (!ranked.length) { // last try: plain title + artist
        const q2 = `${t.title.replace(/\s*[([].*?[)\]]/g, '')} ${(t.artist || '').split(/,|&/)[0]} official audio`;
        ranked = rank(await mirrorSearch(q2, 'videos'));
      }
    }
    const ids = ranked.slice(0, 4).map((c) => c.id);
    if (ids.length) { cache[k] = ids; saveCache(); }
    return ids;
  })().finally(() => pending.delete(k));
  pending.set(k, p);
  return p;
}
/** More uploads of the same song (official video, lyric video, audio) when the first ones are
 *  blocked outside YouTube by their label. */
export async function findMore(t, exclude = new Set()) {
  const base = `${(t.artist || '').split(/,|&/)[0]} ${t.title.replace(/\s*[([].*?[)\]]/g, '')}`;
  const lists = await Promise.all([mirrorSearch(base, 'videos'), mirrorSearch(base + ' lyrics', 'videos'), mirrorSearch(base + ' official audio', 'videos')]);
  const seen = new Set(exclude), out = [];
  for (const c of lists.flat().map((c) => ({ id: c.id, s: score(c, t) })).filter((c) => c.s >= 40).sort((x, y) => y.s - x.s)) {
    if (seen.has(c.id)) continue; seen.add(c.id); out.push(c.id);
  }
  const ids = out.slice(0, 5);
  if (ids.length) { cache[t.id] = [...(cache[t.id] || []), ...ids].slice(0, 8); saveCache(); }
  return ids;
}
/** Look up full versions ahead of time (2 at a time) so pressing play is instant. */
const preQ = []; let preRun = 0;
export function prefetchFull(tracks, key) {
  for (const t of tracks) if (t && !cache[t.id]?.length && !preQ.includes(t)) preQ.push(t);
  const pump = () => { while (preRun < 2 && preQ.length) { const t = preQ.shift(); if (cache[t.id]?.length) continue; preRun++; findFull(t, key).catch(() => {}).finally(() => { preRun--; pump(); }); } };
  pump();
}
export const hasFull = (id) => !!cache[id]?.length;
export const forgetFull = (id, vid) => { if (cache[id]) { cache[id] = cache[id].filter((x) => x !== vid); if (!cache[id].length) delete cache[id]; saveCache(); } };

/* ---------------- YouTube player adapter (same shape as the audio engine) ---------------- */
let apiP = null;
function loadAPI() {
  if (window.YT?.Player) return Promise.resolve();
  return (apiP ||= new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
    s.onerror = () => { apiP = null; rej(new Error('yt api')); };
    document.head.appendChild(s);
  }));
}

export class YTPlayer extends EventTarget {
  constructor(mount) { super(); this.mount = mount; this.p = null; this.ready = null; this._paused = true; this.videoId = null; this._vol = 0.85; }
  warm() { return loadAPI().then(() => this._create()).catch(() => {}); }
  _create() {
    return (this.ready ||= new Promise((res) => {
      this.p = new YT.Player(this.mount, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, controls: 0, rel: 0, iv_load_policy: 3, fs: 0, disablekb: 1, modestbranding: 1, origin: location.origin },
        events: {
          onReady: () => { this.p.setVolume(Math.round(this._vol * 100)); res(); },
          onStateChange: (e) => {
            const S = YT.PlayerState;
            if (e.data === S.PLAYING) { this._paused = false; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('loadedmetadata')); this._settle?.(true); }
            else if (e.data === S.PAUSED) { this._paused = true; this.dispatchEvent(new Event('pause')); }
            else if (e.data === S.ENDED) { this._paused = true; this.dispatchEvent(new Event('pause')); this.dispatchEvent(new Event('ended')); }
            else if (e.data === S.BUFFERING) this.dispatchEvent(new Event('waiting'));
          },
          onError: (e) => { this.lastError = e.data; this._settle?.(false); this.dispatchEvent(new Event('error')); },
        },
      });
    }));
  }
  /** Load a video and start it. Resolves true once it plays, false if it can't be embedded. */
  async load(videoId, { autoplay = true } = {}) {
    await loadAPI(); await this._create();
    this.videoId = videoId; this.lastError = null;
    const ok = new Promise((res) => { this._settle = (v) => { this._settle = null; res(v); }; setTimeout(() => this._settle?.('slow'), 6000); });
    if (autoplay) this.p.loadVideoById(videoId); else { this.p.cueVideoById(videoId); this._settle(true); }
    return ok;
  }
  play() { this.p?.playVideo(); return Promise.resolve(); }
  pause() { this.p?.pauseVideo(); }
  stop() { try { this.p?.stopVideo(); } catch {} this._paused = true; }
  get paused() { return this._paused; }
  get currentTime() { try { return this.p?.getCurrentTime?.() || 0; } catch { return 0; } }
  set currentTime(v) { this.p?.seekTo(v, true); }
  get duration() { try { return this.p?.getDuration?.() || 0; } catch { return 0; } }
  set volume(v) { this._vol = v; try { this.p?.setVolume(Math.round(v * 100)); } catch {} }
  setRate(r) { try { this.p?.setPlaybackRate(r); } catch {} }
}
