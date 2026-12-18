import { $, $$, esc, uid, fmtTime, debounce, toast as baseToast, gradientFor, paintRange, averageColor } from './util.js';
import { db } from './db.js';
import { readTags, guessFromName, audioDuration } from './id3.js';
import { AudioEngine, EQ_FREQS, EQ_PRESETS, DEFAULT_SOUND, FX_PRESETS, QUALITY, HP_PRESETS } from './audio-engine.js';
import { findFull, findMore, forgetFull, YTPlayer, searchYT, prefetchFull } from './full.js';
import { IN_APP, NativePlayer, nativeCmd } from './native.js';
import { setSfx, unlockSfx, sfxLogo, sfxDive, sfxShine, sfxEnter } from './sfx.js';
import { SERVICES, parseLink, linkInfo, fullSongLinks, COUNTRY, searchSongs, searchArtists, searchAll, artistArt, artistPage, albumPage, topCharts, cachedCharts, sized, songKey, quickSongs, quickArtists, viralPool, cachedViral, searchViral, recommendFor, readPlaylist, coverFor } from './sources.js';
import { setLang, defaultLang, getLang, tr } from './i18n.js';
import { parseLRC, isSynced, fetchLyrics } from './lyrics.js';
import { speakerMapHTML, SpeakerMaps, focusFor, defaultDevice } from './speakers.js';

const VERSION = '4.8.1';
const MAC_DL = 'https://github.com/380ziyan-msd/Ziam/releases/latest/download/Ziam-mac.zip';
const IN_MAC_APP = /ZiamMac/.test(navigator.userAgent) || new URLSearchParams(location.search).get('app') === 'mac';
const ON_MAC = /Macintosh|Mac OS X/.test(navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent) && navigator.maxTouchPoints < 2;
if (IN_MAC_APP) document.documentElement.classList.add('mac-app');
const WIN_DL = 'https://github.com/380ziyan-msd/Ziam/releases/latest/download/Ziam-Setup.exe';
const IN_WIN_APP = /ZiamWin/.test(navigator.userAgent) || new URLSearchParams(location.search).get('app') === 'win';
const ON_WIN = /Windows NT/.test(navigator.userAgent);
const AND_DL = 'https://github.com/380ziyan-msd/Ziam/releases/latest/download/Ziam-android.apk';
const IN_AND_APP = /ZiamAndroid/.test(navigator.userAgent) || new URLSearchParams(location.search).get('app') === 'android';
const ON_ANDROID = /Android/.test(navigator.userAgent);
const ON_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (ON_IOS) document.documentElement.classList.add('ios');
const IS_STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** iPhone home-screen app: iOS can report a viewport shorter than the screen, leaving a black band at the bottom.
 *  The app always fills the whole screen there, so size it to the screen itself. */
function fitIphoneScreen() {
  if (!(/iPhone|iPod/.test(navigator.userAgent) && IS_STANDALONE)) return;
  const portrait = matchMedia('(orientation: portrait)').matches;
  const h = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const tall = h > innerHeight + 4;
  document.documentElement.classList.toggle('ios-tall', tall);
  if (tall) document.documentElement.style.setProperty('--app-h', h + 'px');
}
fitIphoneScreen();
addEventListener('resize', fitIphoneScreen); addEventListener('orientationchange', () => setTimeout(fitIphoneScreen, 300));
const COARSE = matchMedia('(pointer: coarse)').matches;
if (COARSE) document.documentElement.classList.add('phone');
if (IN_AND_APP) document.documentElement.classList.add('android-app');
function showIosInstall() {
  if ($('.ios-sheet')) return;
  const isSafari = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
  const share = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const plus = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const fr = getLang() === 'fr';
  const T = fr ? {
    h: 'Installe Ziam sur ton iPhone', p: 'Ça devient une vraie app : sa propre icône, plein écran, sans les barres de Safari.',
    warn: 'Ouvre d’abord cette page dans <b>Safari</b> — seul Safari peut ajouter des apps à l’écran d’accueil.',
    s1: 'Touche <b>Partager</b> en bas de Safari', s2: 'Descends et touche <b>Sur l’écran d’accueil</b>', s3: 'Touche <b>Ajouter</b> — Ziam est sur ton écran d’accueil', ok: 'C’est compris',
  } : {
    h: 'Install Ziam on your iPhone', p: 'It becomes a real app: its own icon, full screen, no Safari bars.',
    warn: 'Open this page in <b>Safari</b> first — only Safari can add apps to the Home Screen.',
    s1: 'Tap <b>Share</b> at the bottom of Safari', s2: 'Scroll and tap <b>Add to Home Screen</b>', s3: 'Tap <b>Add</b> — Ziam is on your Home Screen', ok: 'Got it',
  };
  const el = document.createElement('div');
  el.className = 'ios-sheet';
  el.setAttribute('data-notr', '');
  el.innerHTML = `<div class="ios-card lg-panel" role="dialog" aria-label="${T.h}">
    <img src="icons/icon-180.png" alt="">
    <h2>${T.h}</h2>
    <p>${T.p}</p>
    ${isSafari ? '' : `<div class="ios-warn">${T.warn}</div>`}
    <ol>
      <li><i>${share}</i><span>${T.s1}</span></li>
      <li><i>${plus}</i><span>${T.s2}</span></li>
      <li><i><img src="icons/icon-180.png" alt=""></i><span>${T.s3}</span></li>
    </ol>
    <button class="btn primary lg" data-ios-close>${T.ok}</button>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.closest('[data-ios-close]')) { el.classList.remove('on'); setTimeout(() => el.remove(), 400); }
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const APPLE = 'cubic-bezier(.16,1,.3,1)';
function toast(msg, ms) { baseToast(msg, ms); const t = $('#toasts').lastElementChild; if (t) t.classList.add('lg'); }

/* ============================================================
   ICONS
   ============================================================ */
const I = {
  play: '<svg viewBox="0 0 24 24" class="fill"><path d="M7 4l13 8-13 8z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  more: '<svg viewBox="0 0 24 24" class="fill"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  import: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M3 6h13M3 12h13M3 18h9M19 14v7M16 18l3 3 3-3"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  lyrics: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" class="heart"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  heartFill: '<svg viewBox="0 0 24 24" class="fill"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 10v4M22 12h-2"/></svg>',
  headphones: '<svg viewBox="0 0 24 24"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>',
  sliders: '<svg viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/></svg>',
  hall: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6M2 10l10-7 10 7"/></svg>',
  orbit: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-30 12 12)"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
  palette: '<svg viewBox="0 0 24 24"><circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7H16a6 6 0 0 0 6-6C22 6 17.5 2 12 2z"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>',
  disc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>',
  play2: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  device: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="14" height="10" rx="2"/><path d="M6 18h6M9 14v4"/><rect x="17" y="8" width="5" height="12" rx="1"/></svg>',
  db: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M18 15l-6-6-6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  trend: '<svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
};

/* ============================================================
   SETTINGS
   ============================================================ */
const ACCENTS = ['#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#66d4cf', '#40c8e0', '#d1d1d6'];
const GLASS_TINTS = ['auto', '#0a84ff', '#bf5af2', '#ff375f', '#ff9f0a', '#30d158', '#40c8e0', '#ffffff', '#000000'];
const WALLPAPERS = {
  'Ziam Eclipse': { dark: ['#020203', '#0a0a0e', '#020203'], light: ['#f3f3f5', '#e8e8ed', '#fafafa'] },
  Noir:     { dark: ['#000000', '#000000', '#000000'], light: ['#f5f5f7', '#f5f5f7', '#ffffff'] },
  Midnight: { dark: ['#05050c', '#160c30', '#020b16'], light: ['#f5f5f7', '#ece9f7', '#e8f1fb'] },
  Nebula:   { dark: ['#0b0221', '#2a0845', '#000000'], light: ['#f6effd', '#efe3fb', '#ffffff'] },
  Aurora:   { dark: ['#00120c', '#062a33', '#170828'], light: ['#eefaf5', '#e6f3fa', '#f1eafb'] },
  Sunset:   { dark: ['#170707', '#2b0d22', '#2a1405'], light: ['#fff3ee', '#fbeaf3', '#fff6e8'] },
  Ocean:    { dark: ['#00081a', '#04223b', '#00161f'], light: ['#eef5ff', '#e5f1fb', '#e8fbfb'] },
  Rose:     { dark: ['#14050b', '#2a0a1c', '#100513'], light: ['#fff0f4', '#fbe6ef', '#f7ecfb'] },
  Forest:   { dark: ['#040e08', '#0e2214', '#08160f'], light: ['#f0f8f1', '#e6f3e9', '#eef7f3'] },
  Graphite: { dark: ['#0a0a0a', '#18181a', '#0d0d0f'], light: ['#f2f2f2', '#e9e9ec', '#f6f6f6'] },
};
const DEFAULT_SETTINGS = {
  lang: '', theme: 'dark', accent: '#0a84ff', accent2: '#bf5af2', glassTint: 'auto', glass: 18, refract: false,
  wallpaper: 'Noir', wpCustom: ['#000000', '#101018', '#000000'], wpBlur: 24, wpDim: 0.45,
  animatedBg: true, orbs: true, grain: false, radius: 22, fontScale: 1, reduceMotion: false,
  showIntro: true, onlineLyrics: true, autoplay: true, name: '',
  fullSongs: true, ytKey: '', perf: 'smooth', sfx: true, v3: true,
  npView: 'video', spkDevice: '', karaokeLvl: 0.85,
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const loadArr = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const S = load('ziam.settings', clone(DEFAULT_SETTINGS));
S.fullSongs = true; // every song plays complete — never a short preview
// v3: the heavy effects that caused lag are now opt-in
if (COARSE && !S.phoneCover) { S.phoneCover = true; S.npView = 'cover'; try { localStorage.setItem('ziam.settings', JSON.stringify(S)); } catch {} }
if (!S.v3) { Object.assign(S, { v3: true, refract: false, grain: false, perf: 'smooth', fullSongs: true, sfx: true }); try { localStorage.setItem('ziam.settings', JSON.stringify(S)); } catch {} }
// v4: better full-song matching (no karaoke / covers) — forget the old matches
try { if (localStorage.getItem('ziam.ytv') !== '4') { localStorage.removeItem('ziam.yt'); localStorage.setItem('ziam.ytv', '4'); } } catch {}
const saveSettings = () => store('ziam.settings', S);
const saveSound = () => store('ziam.sound', engine.s);

/* ============================================================
   STATE
   ============================================================ */
const engine = new AudioEngine();
engine.apply(load('ziam.sound', DEFAULT_SOUND));
const yt = new YTPlayer(document.getElementById('yt-frame'));
// Inside the Ziam iPhone app, full songs are played by the iPhone itself (Apple Music)
const nat = IN_APP ? new NativePlayer() : null;
if (IN_APP) document.documentElement.classList.add('in-app');
/** One player for the app: the Sound Lab engine (previews, files) or YouTube (full songs). */
const player = new (class extends EventTarget {
  get src() { return state.mode === 'full' ? (nat || yt) : engine; }
  get paused() { return this.src.paused; }
  get currentTime() { return this.src.currentTime; }
  set currentTime(v) { this.src.currentTime = v; }
  get duration() { return this.src.duration; }
  play() { return this.src.play(); }
  pause() { this.src.pause(); }
})();
// Ziam for Mac shapes full songs natively: it needs to know when music plays
const HAS_NATIVE_FX = !!window.__ZIAM_FX && !!window.webkit?.messageHandlers?.ziamfx;
const nativeFX = { state: HAS_NATIVE_FX ? 'ready' : 'none', out: '', device: '' };
window.__ziamFXStatus = (st) => {
  const was = nativeFX.state;
  Object.assign(nativeFX, st);
  if (st.state === 'denied' && was !== 'denied') toast('Allow Ziam in System Settings to shape full songs', 4200);
  if (st.state === 'on' && was !== 'on') toast('Ziam Sound Engine on', 1600);
  window.dispatchEvent(new Event('ziamfx'));
};
for (const ev of ['play', 'pause', 'ended']) player.addEventListener(ev, () => { engine.nativePlaying = ev === 'play'; engine.syncNative(); });
for (const src of [engine, nat || yt]) for (const ev of ['play', 'pause', 'ended', 'loadedmetadata', 'error', 'waiting']) {
  src.addEventListener(ev, () => { if ((state.mode === 'full') === (src !== engine)) player.dispatchEvent(new Event(ev)); });
}

const state = {
  tracks: [], playlists: [], linked: [],
  likes: new Set(loadArr('ziam.likes')),
  recent: loadArr('ziam.recent'),
  recentSearches: loadArr('ziam.searches'),
  cache: new Map(),      // id → track (catalog)
  lists: new Map(),      // key → track list (for play buttons)
  queue: [], qi: -1, shuffle: false, repeat: 'off', mode: 'fx',
  current: null, lyrics: null, lyricsFor: null, npPane: 'none',
  route: 'home', libTab: 'songs', searchTab: 'top', searchQ: '',
  charts: null, wallpaperUrl: null, installPrompt: null, fxPreset: null,
};
const remember = (t) => { if (t && (t.kind === 'preview' || t.kind === 'yt')) state.cache.set(t.id, t); return t; };
function snapTrack(id) { for (const p of state.playlists) { const s = p.snap?.[id]; if (s) return s; } return null; }
const findTrack = (id) => state.tracks.find((t) => t.id === id) || state.cache.get(id) || snapTrack(id) || state.recent.find((t) => t.id === id) || state.queue.find((t) => t.id === id);
const isLiked = (t) => !!t && state.likes.has(t.id);
const likedTracks = () => [...state.likes].map(findTrack).filter(Boolean).reverse();
const setList = (key, list) => { state.lists.set(key, list); list.forEach(remember); return key; };

const objUrls = new Map();
const blobUrl = (k, b) => { if (!b) return null; if (!objUrls.has(k)) objUrls.set(k, URL.createObjectURL(b)); return objUrls.get(k); };
const artUrl = (t) => !t ? null : t.artBlob ? blobUrl('art:' + t.id, t.artBlob) : (t.art || null);
function artHTML(t, size = 300) {
  let u = artUrl(t);
  if (u && !t.artBlob) u = sized(u, S.quality === 'low' ? Math.min(size, 200) : size);
  if (u) return `<img class="artimg" src="${esc(u)}" alt="" loading="lazy" decoding="async" draggable="false">`;
  return `<div class="artimg" style="background:${gradientFor((t && (t.album || t.title)) || 'ziam')}">${I.note}</div>`;
}
const audioUrl = (t) => (t.kind === 'file' ? blobUrl('audio:' + t.id, t.blob) : t.url);

/* ============================================================
   APPEARANCE
   ============================================================ */
const mqLight = matchMedia('(prefers-color-scheme: light)');
const theme = () => (S.theme === 'auto' ? (mqLight.matches ? 'light' : 'dark') : S.theme);
const canRefract = !!window.chrome && /Chrome\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent);
async function applyAppearance() {
  const r = document.documentElement, th = theme();
  r.dataset.theme = th;
  r.style.setProperty('--accent', S.accent);
  r.style.setProperty('--accent-2', S.accent2);
  r.style.setProperty('--lg-blur', S.glass + 'px');
  r.style.setProperty('--radius', S.radius + 'px');
  r.style.setProperty('--font-scale', S.fontScale);
  if (S.glassTint === 'auto') r.style.removeProperty('--glass-tint');
  else r.style.setProperty('--glass-tint', `color-mix(in srgb, ${S.glassTint} 24%, transparent)`);
  r.classList.toggle('reduce-motion', !!S.reduceMotion);
  r.classList.toggle('perf-max', S.perf === 'max');
  r.classList.toggle('refract', canRefract && S.refract && S.perf === 'max');
  const app = $('#app');
  app.classList.toggle('static-bg', !S.animatedBg);
  app.classList.toggle('no-orbs', !S.orbs);
  app.classList.toggle('no-grain', !S.grain);
  app.classList.toggle('wp-ziam', S.wallpaper === 'Ziam Eclipse');
  const bg = S.wallpaper === 'Custom' ? S.wpCustom : (WALLPAPERS[S.wallpaper] || WALLPAPERS.Noir)[th];
  r.style.setProperty('--bg-a', bg[0]); r.style.setProperty('--bg-b', bg[1]); r.style.setProperty('--bg-c', bg[2]);
  r.style.setProperty('--wp-blur', S.wpBlur + 'px');
  r.style.setProperty('--wp-dim', S.wpDim);
  const photo = $('#wp-photo');
  let img = null;
  if (S.wallpaper === 'Photo') {
    if (!state.wallpaperUrl) { const rec = await db.get('kv', 'wallpaper').catch(() => null); if (rec?.blob) state.wallpaperUrl = URL.createObjectURL(rec.blob); }
    img = state.wallpaperUrl;
  } else if (S.wallpaper === 'Album Art') img = artUrl(state.current);
  photo.classList.toggle('on', !!img);
  photo.classList.toggle('art', S.wallpaper === 'Album Art');
  if (img) photo.style.backgroundImage = `url('${img}')`;
  $('#wp-dim').classList.toggle('on', !!img);
  $('meta[name="theme-color"]').content = th === 'light' ? bg[0] : '#000000';
}
mqLight.addEventListener?.('change', () => S.theme === 'auto' && applyAppearance());

/* ============================================================
   INTRO  (black → logo → dive into the note → white → grey → black → Welcome → Dive in)
   ============================================================ */
let introAbort = false;
function buildWelcomeTitle() {
  let i = 0;
  $('.w-title').innerHTML = 'Welcome to Ziam'.split(' ').map((w) =>
    `<span class="word">${[...w].map((c) => `<span class="ch ${w === 'Ziam' ? 'z' : ''}" style="--i:${i++}">${esc(c)}</span>`).join('')}</span>`
  ).join('<span class="ch" style="--i:0">&nbsp;</span>');
}
async function playIntro() {
  introAbort = false;
  const intro = $('#intro'), wrap = $('#intro-logo-wrap'), logo = $('#intro-logo'), white = $('#intro-white'), wel = $('#intro-welcome'), btn = $('#dive-btn');
  intro.classList.remove('gone'); intro.style.opacity = '';
  [intro, wrap, logo, white, wel, btn].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  wrap.style.display = ''; wel.classList.remove('on'); wel.style.transform = ''; btn.classList.remove('ready'); btn.style.visibility = '';
  white.style.opacity = 0; white.style.background = '#fff';
  Object.assign(logo.style, { opacity: 0, transform: '', filter: '' });
  buildWelcomeTitle();
  setTimeout(() => $('#intro-skip').classList.add('on'), 900);
  try {
    unlockSfx();
    await wait(120);
    // 1 — the logo blooms out of the dark, then stays on screen for a second (gently breathing)
    sfxLogo();
    logo.animate([
      { opacity: 0, transform: 'scale(.86)', filter: 'blur(16px) brightness(.5)' },
      { opacity: 1, transform: 'scale(1)', filter: 'blur(0px) brightness(1)', offset: 0.42 },
      { opacity: 1, transform: 'scale(1.035)', filter: 'blur(0px) brightness(1)' },
    ], { duration: 1900, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    await wait(1850);
    if (introAbort) return;
    // drop the filter before the dive so the zoom stays crisp and light
    Object.assign(logo.style, { opacity: 1, transform: 'scale(1.035)', filter: 'none' }); logo.getAnimations().forEach((a) => a.cancel());
    // 2 — one continuous dive into the white music note (exponential zoom = constant perceived speed)
    const r = wrap.getBoundingClientRect();
    const nx = r.left + r.width * 0.703, ny = r.top + r.height * 0.555;
    const dx = innerWidth / 2 - nx, dy = innerHeight / 2 - ny;
    const cover = Math.hypot(innerWidth, innerHeight) / (r.width * 0.03);
    wrap.style.transformOrigin = '70.3% 55.5%';
    const smooth = (x) => x * x * (3 - 2 * x);
    const N = 48, frames = [];
    for (let i = 0; i <= N; i++) {
      const pp = i / N, e = smooth(pp), f = smooth(Math.min(1, pp / 0.6));
      frames.push({ offset: pp, transform: `translate(calc(-50% + ${dx * f}px), calc(-50% + ${dy * f}px)) scale(${Math.pow(cover, e)})` });
    }
    const Z = 1250; // fast dive
    sfxDive(Z / 1000);
    const zoom = wrap.animate(frames, { duration: Z, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    white.animate([{ opacity: 0 }, { opacity: 0, offset: 0.58 }, { opacity: 1, offset: 0.9 }, { opacity: 1 }], { duration: Z, fill: 'forwards' });
    setTimeout(() => !introAbort && sfxShine(), Z * 0.82);
    await zoom.finished;
    if (introAbort) return;
    wrap.style.display = 'none';
    // 3 — the light melts to grey, then black, while "Welcome to Ziam" rises
    white.animate([{ background: '#ffffff' }, { background: '#8e8e93', offset: 0.42 }, { background: '#000000' }], { duration: 1500, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    await wait(750);
    if (introAbort) return;
    wel.classList.add('on');
    btn.addEventListener('animationend', () => btn.classList.add('ready'), { once: true });
  } catch { /* cancelled */ }
}
async function dive() {
  engine.init();
  const btn = $('#dive-btn'), wel = $('#intro-welcome'), portal = $('#dive-portal');
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const wr = wel.getBoundingClientRect();
  wel.style.transformOrigin = `${cx - wr.left}px ${cy - wr.top}px`;
  Object.assign(portal.style, { display: '', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', opacity: 0,
    background: 'radial-gradient(closest-side, rgba(70,70,80,.9), #000 85%)', borderRadius: '999px' });
  const scale = (Math.hypot(innerWidth, innerHeight) * 2.2) / Math.min(r.width, r.height);
  const D = 1200;
  sfxEnter(D / 1000);
  wel.animate([
    { transform: 'scale(1)', filter: 'blur(0)', opacity: 1, easing: 'cubic-bezier(.45,0,.55,1)' },
    { transform: 'scale(1.35)', filter: 'blur(0)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.7,0,.9,.6)' },
    { transform: 'scale(14)', filter: 'blur(14px)', opacity: 0 },
  ], { duration: D, fill: 'forwards' });
  const a = portal.animate([
    { opacity: 0, transform: 'scale(1)' },
    { opacity: 0.6, transform: 'scale(1.35)', offset: 0.4, easing: 'cubic-bezier(.7,0,.9,.6)' },
    { opacity: 1, transform: `scale(${scale})` },
  ], { duration: D, fill: 'forwards' });
  await a.finished;
  finishIntro(true);
  await portal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' }).finished;
  portal.style.display = 'none';
}
function finishIntro(entering) {
  introAbort = true;
  $('#intro').classList.add('gone');
  showApp(entering);
}
async function skipIntro() {
  introAbort = true;
  engine.init();
  await $('#intro').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).finished;
  finishIntro(true);
}
function showApp(entering) {
  const app = $('#app');
  app.classList.add('ready'); app.setAttribute('aria-hidden', 'false');
  if (entering) { app.classList.add('entering'); setTimeout(() => app.classList.remove('entering'), 1600); }
  route();
}

/* ============================================================
   ROUTER
   ============================================================ */
const VIEWS = { home: viewHome, viral: viewViral, search: viewSearch, library: viewLibrary, sound: viewSound, settings: viewSettings, playlist: viewPlaylist, liked: viewLiked, artist: viewArtist, album: viewAlbum };
const DOCK = { home: 'home', viral: 'home', search: 'search', library: 'library', liked: 'library', playlist: 'library', sound: 'sound', settings: 'settings', artist: 'search', album: 'search' };
let routeArg = '';
function route() {
  const h = location.hash.slice(1) || 'home';
  const i = h.indexOf('/');
  const name = i < 0 ? h : h.slice(0, i);
  routeArg = i < 0 ? '' : decodeURIComponent(h.slice(i + 1));
  state.route = VIEWS[name] ? name : 'home';
  if (state.route === 'search' && routeArg) state.searchQ = routeArg;
  $$('.dock-btn').forEach((a) => a.classList.toggle('active', a.dataset.view === DOCK[state.route]));
  document.body.classList.toggle('on-home', state.route === 'home');
  renderView();
  $('#main').scrollTo({ top: 0, behavior: 'instant' });
}
function renderView(quiet) {
  const html = VIEWS[state.route](routeArg);
  $('#views').innerHTML = `<div class="view ${quiet ? 'quiet' : ''}" id="view-${state.route}">${html}</div>`;
  afterRender(quiet);
}
function rerender() { const y = $('#main').scrollTop; renderView(true); $('#main').scrollTop = y; }
function afterRender(quiet) {
  $$('#views .range').forEach(paintRange);
  if (quiet) $$('#views .reveal').forEach((el) => el.classList.add('in'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.06 });
    $$('#views .reveal').forEach((el, i) => { el.style.setProperty('--d', Math.min(i, 6) * 0.07 + 's'); io.observe(el); });
  }
  $$('#views [data-tilt]').forEach((el) => bindTilt(el, +el.dataset.tilt || 14));
  $$('#views [data-artist-art]').forEach(async (el) => { const u = await artistArt(el.dataset.artistArt, el.dataset.name); if (u) { el.style.backgroundImage = `url('${u}')`; el.innerHTML = ''; el.style.background = ''; el.style.backgroundImage = `url('${u}')`; el.style.backgroundSize = 'cover'; } });
  ({ sound: bindSound, settings: bindSettings, home: loadHome, viral: () => loadViral(routeArg), search: () => runSearchPage(state.searchQ), artist: () => loadArtist(routeArg), album: () => loadAlbum(routeArg), library: loadLibrary })[state.route]?.();
  markPlaying();
}

/* ============================================================
   COMPONENTS
   ============================================================ */
function tile(t, listKey, extra = '') {
  return `<button class="tile" data-play="${esc(t.id)}" data-list="${esc(listKey)}">
    <div class="art">${artHTML(t)}${extra}<span class="play-fab lg">${I.play}</span></div>
    <div class="t1">${esc(t.title)}</div><div class="t2">${esc(t.artist || 'Unknown Artist')}</div></button>`;
}
function artistTile(a) {
  return `<a class="tile round" href="#artist/${a.id}"><div class="art"><div class="artimg" data-artist-art="${a.id}" data-name="${esc(a.name)}" style="background:${gradientFor(a.name)}">${I.user}</div></div>
    <div class="t1">${esc(a.name)}</div><div class="t2">${esc(a.genre || 'Artist')}</div></a>`;
}
function albumTile(al) {
  return `<a class="tile" href="#album/${al.id}"><div class="art"><div class="artimg" style="background-image:url('${esc(al.art)}')"></div></div>
    <div class="t1">${esc(al.title)}</div><div class="t2">${esc(al.year ? al.year + ' · ' : '')}${esc(al.artist)}</div></a>`;
}
function trackRow(t, i, listKey, extra = '') {
  const badge = t.viral ? '<span class="badge vr">VIRAL</span>' : t.kind === 'file' ? '<span class="badge">FILE</span>' : t.kind === 'yt' ? '<span class="badge">YT MUSIC</span>' : '';
  return `<div class="trk" style="--i:${Math.min(i, 30)}" data-play="${esc(t.id)}" data-list="${esc(listKey)}">
    <div class="n" data-n="${i + 1}">${i + 1}</div>
    <div class="a">${artHTML(t, 120)}</div>
    <div style="min-width:0"><div class="tt">${esc(t.title)}${badge}</div><div class="ta">${esc(t.artist || 'Unknown Artist')}</div></div>
    <div class="al">${esc(t.album || '')}</div>
    <div class="d">${fmtTime(t.fullDuration || t.duration)}</div>
    <button class="lg icon-btn ${isLiked(t) ? 'liked' : ''}" data-like="${esc(t.id)}" title="Like">${I.heart}</button>
    <button class="lg icon-btn" data-menu="${esc(t.id)}" data-extra="${esc(extra)}" title="More">${I.more}</button>
  </div>`;
}
function tracksHTML(list, key, extra) { setList(key, list); return `<div class="tracks">${list.map((t, i) => trackRow(t, i, key, extra)).join('')}</div>`; }
function emptyState(icon, title, text, actions = '') {
  return `<div class="empty"><div class="big-ico lg-panel">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actions}</div>`;
}
const svcBadge = (service) => { const s = SERVICES[service] || SERVICES.web; return `<div class="src-logo" style="background:${s.color}">${s.glyph}</div>`; };
const skeletonRow = (n = 6, round) => `<div class="row-scroll">${Array.from({ length: n }, () => `<div class="tile ${round ? 'round' : ''}"><div class="art skeleton"></div><div class="t1 skeleton" style="height:12px;border-radius:6px;margin-top:12px;width:80%"></div></div>`).join('')}</div>`;
const listOf = (key) => state.lists.get(key) || [];
const songs = (n) => `${n} song${n === 1 ? '' : 's'}`;

/* ============================================================
   HOME
   ============================================================ */
function greeting() {
  const h = new Date().getHours();
  const g = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return S.name ? `${g}, ${S.name}` : g;
}
const FX_TILES = [
  ['Studio', I.sparkle, '#0a84ff', 'Pure, untouched sound'], ['Bass Boost', I.wave, '#ff375f', 'Deep, punchy low end'],
  ['Concert Hall', I.hall, '#bf5af2', 'Wide live reverb'], ['Slowed + Reverb', I.moon, '#5e5ce6', 'Dreamy and slow'],
  ['Nightcore', I.bolt, '#ff9f0a', 'Faster, higher, brighter'], ['8D Audio', I.orbit, '#30d158', 'Sound that circles you'],
  ['Lo-Fi', I.headphones, '#a2845e', 'Warm, dusty, mellow'], ['Vocal Clarity', I.mic, '#40c8e0', 'Voices front and center'],
];
const fxTiles = () => FX_TILES.map(([n, ico, col, sub]) => `<button class="lg-panel fx-tile lg reveal ${state.fxPreset === n ? 'on' : ''}" style="border-radius:var(--radius)" data-fx-preset="${esc(n)}">
  <div><div class="ico" style="background:${col}">${ico}</div><b>${esc(n)}</b></div><small>${esc(sub)}</small></button>`).join('');
const GENRES = [
  ['Pop', '#ff375f', '#ff9f0a'], ['Hip-Hop', '#5e5ce6', '#bf5af2'], ['Rap français', '#0a84ff', '#5e5ce6'], ['Electronic', '#0a84ff', '#40c8e0'],
  ['R&B', '#bf5af2', '#ff375f'], ['Afrobeats', '#ff9f0a', '#30d158'], ['Rock', '#ff453a', '#3a0a0a'], ['Chill', '#30d158', '#0a84ff'],
  ['Jazz', '#a2845e', '#2c1d10'], ['K-Pop', '#ff2d92', '#5e5ce6'], ['Latin', '#ffd60a', '#ff453a'], ['Classical', '#8e8e93', '#1c1c1e'],
];
function viewHome() {
  const recent = state.recent.slice(0, 16);
  return `
  <section class="hero reveal">
    <div class="hero-bg"></div>
    <div>
      <div class="hero-eyebrow">${esc(greeting())}</div>
      <h1>Feel every note in <span class="grad">Ziam</span>.</h1>
      <p>Search any song or artist, push the bass, add reverb, change the key — then watch the lyrics flow.</p>
      <div class="hero-actions">
        <button class="btn primary lg" data-home="charts">${I.play} Play Top Charts</button>
        <button class="btn lg" data-home="import">${I.import} Import</button>
        <a class="btn lg" href="#settings/sources">${I.link} Link Playlists</a>
        ${ON_MAC && !IN_MAC_APP ? `<a class="btn lg mac-dl" href="${MAC_DL}">${I.download} Download for Mac</a>` : ''}
        ${ON_WIN && !IN_WIN_APP ? `<a class="btn lg mac-dl" href="${WIN_DL}">${I.download} Download for Windows</a>` : ''}
        ${ON_ANDROID && !IN_AND_APP ? `<a class="btn lg mac-dl" href="${AND_DL}">${I.download} Download for Android</a>` : ''}
        ${ON_IOS && !IS_STANDALONE ? `<button class="btn lg mac-dl" data-home="ios">${I.download} Install on iPhone</button>` : ''}
      </div>
      <button class="hero-search lg" data-home="search">${I.search} Search songs, artists, albums…</button>
    </div>
    <div class="hero-3d">
      <div class="hero-logo"><img src="icons/icon-512.png" alt="Ziam" /></div>
    </div>
  </section>

  <section class="section reveal">
    <div class="section-head"><h2><span class="vr-dot"></span>Viral on TikTok</h2><a class="link" href="#viral">See all</a></div>
    <form class="viral-search inline lg-panel" data-viral-form>${VS_ICON}<input name="q" placeholder="Search viral TikTok sounds" autocomplete="off" aria-label="Search viral TikTok sounds"></form>
    <div id="viral-row">${skeletonRow(7)}</div>
  </section>

  <section class="section reveal" id="rec-sec" ${seedArtists().length ? '' : 'hidden'}>
    <div class="section-head"><div><h2>Recommended for You</h2><p class="lede rec-sub" id="rec-sub" data-notr></p></div><button class="link" data-home="recs">Play All</button></div>
    <div id="rec-row">${skeletonRow(7)}</div>
  </section>

  <section class="section reveal">
    <div class="section-head"><h2>Top Charts · ${esc(COUNTRY.toUpperCase())}</h2><button class="link" data-home="charts">Play All</button></div>
    <div id="charts-row">${skeletonRow(7)}</div>
  </section>

  ${recent.length ? `<section class="section reveal"><div class="section-head"><h2>Recently Played</h2></div>
    <div class="row-scroll">${(setList('recent', recent), recent.map((t) => tile(t, 'recent')).join(''))}</div></section>` : ''}

  <section class="section reveal">
    <div class="section-head"><h2>Your Music</h2><a class="link" href="#library">Library</a></div>
    <div class="grid">
      <a class="lg-panel src-card lg" href="#liked"><div class="src-logo liked-cover">${I.heartFill}</div><div class="meta"><b>Liked Songs</b><small>${songs(state.likes.size)}</small></div></a>
      ${state.playlists.filter((p) => !p.viral).map((p) => `<a class="lg-panel src-card lg" href="#playlist/${esc(p.id)}"><div class="src-logo" style="background:${gradientFor(p.name)}">${I.list}</div><div class="meta"><b>${esc(p.name)}</b><small>${songs(p.trackIds.length)}</small></div></a>`).join('')}
      ${state.linked.map((l) => `<button class="lg-panel src-card lg" data-linked="${esc(l.id)}">${svcBadge(l.service)}<div class="meta"><b>${esc(l.title)}</b><small>${esc(SERVICES[l.service]?.name || 'Link')}</small></div></button>`).join('')}
      <button class="lg-panel src-card lg" data-home="newpl"><div class="src-logo" style="background:rgba(255,255,255,.1);color:var(--accent)">${I.plus}</div><div class="meta"><b>New Playlist</b><small>Create your own</small></div></button>
    </div>
  </section>

  <section class="section">
    <div class="section-head reveal"><h2>Sound Presets</h2><a class="link" href="#sound">Sound Lab</a></div>
    <div class="grid">${fxTiles()}</div>
  </section>

  <section class="section reveal">
    <div class="section-head"><h2>Explore</h2></div>
    <div class="genre-grid">${GENRES.slice(0, 8).map(([g, a, b]) => `<button class="genre" style="background:linear-gradient(135deg, ${a}, ${b})" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}</div>
  </section>`;
}
async function loadHome() {
  loadViralRow(); loadRecs();
  const box = $('#charts-row'); if (!box) return;
  const draw = (list) => {
    const b = $('#charts-row'); if (!b) return;
    setList('charts', list);
    b.innerHTML = `<div class="row-scroll">${list.map((t, i) => tile(t, 'charts', `<span class="chart-n">${i + 1}</span>`)).join('')}</div>`;
  };
  try {
    if (!state.charts) {
      const old = cachedCharts();
      if (old?.length) { state.charts = old; topCharts(25).then((c) => { if (c?.length && c[0]?.id !== old[0]?.id) { state.charts = c; draw(c); } }).catch(() => {}); }
      else state.charts = await topCharts(25);
    }
    draw(state.charts);
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
    idle(() => warmFull(state.charts, 4), { timeout: 3000 });
  } catch {
    box.innerHTML = '<p class="lede">Connect to the internet to see the charts.</p>';
  }
}

const VS_ICON = '<svg class="vs-ico" viewBox="0 0 24 24"><path d="M14 3v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.6 2.6 2.4 4.2 5 4.4"/></svg>';
const plTile = (p) => { const ts = p.trackIds.map(findTrack).filter(Boolean); const a = ts.find(artUrl);
  const cov = p.cover && !p.viral ? `<div class="artimg" style="background-image:url('${esc(p.cover)}')"></div>` : a ? artHTML(a) : `<div class="pl-cover ${p.viral ? 'vr-cover' : ''}" style="${p.viral ? '' : `background:${gradientFor(p.name)}`}">${p.viral ? VS_ICON : I.list}</div>`;
  return `<a class="tile" href="#playlist/${esc(p.id)}"><div class="art">${cov}</div><div class="t1">${esc(p.name)}</div><div class="t2">${p.viral ? 'Viral · ' : p.source === 'spotify' ? 'Spotify · ' : ''}${songs(p.trackIds.length)}</div></a>`; };

/* ---------- Viral on TikTok (home row) ---------- */
async function loadViralRow() {
  let shown = '';
  const draw = (list) => {
    const b = $('#viral-row'); if (!b || !list?.length) return;
    const l = list.slice(0, 24); const sig = l.map((t) => t.id).join();
    if (sig === shown) return; shown = sig;
    setList('viral-home', l);
    b.innerHTML = `<div class="row-scroll">${l.map((t, i) => tile(t, 'viral-home', `<span class="vr-badge">${i < 3 ? '🔥' : ''}${VS_ICON}</span>`)).join('')}</div>`;
    markPlaying();
  };
  draw(cachedViral());
  try { draw(await viralPool()); } catch {}
  if (!shown) { const b = $('#viral-row'); if (b) b.innerHTML = '<p class="lede">Connect to the internet to see what’s viral.</p>'; }
}
/* ---------- Recommended for you (from what you play and like) ---------- */
function seedArtists() {
  const score = new Map();
  const add = (t, w) => {
    if (!t || t.viral || !t.artist) return;
    const a = t.artist.split(/,|&| feat\.? | ft\.? | x /i)[0].trim();
    if (!a || /unknown/i.test(a)) return;
    score.set(a, (score.get(a) || 0) + w);
  };
  state.recent.forEach((t, i) => add(t, 3 - Math.min(2, i / 8)));
  likedTracks().slice(0, 40).forEach((t) => add(t, 2));
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 4);
}
let recCache = null;
async function loadRecs() {
  const sec = $('#rec-sec'); if (!sec) return;
  const seeds = seedArtists();
  if (!seeds.length) { sec.hidden = true; return; }
  sec.hidden = false;
  const key = seeds.join('|');
  const draw = (l) => {
    const b = $('#rec-row'); if (!b) return;
    setList('recs', l);
    b.innerHTML = `<div class="row-scroll">${l.map((t) => tile(t, 'recs')).join('')}</div>`;
    const sub = $('#rec-sub'); if (sub) sub.textContent = (getLang() === 'fr' ? 'Parce que tu écoutes ' : 'Because you listen to ') + seeds.slice(0, 3).join(', ');
    markPlaying(); warmFull(l, 3);
  };
  if (!recCache) { try { recCache = JSON.parse(localStorage.getItem('ziam.recs') || 'null'); } catch {} }
  if (recCache?.key === key && recCache.list?.length && Date.now() - recCache.at < 12 * 3600e3) { draw(recCache.list); return; }
  if (recCache?.list?.length) draw(recCache.list); // old picks while the new ones load
  const exclude = new Set([...state.recent, ...likedTracks()].map(songKey));
  const list = await recommendFor(seeds, exclude, 24).catch(() => []);
  if (!list.length) { if (!recCache?.list?.length) sec.hidden = true; return; }
  recCache = { key, list, at: Date.now() }; store('ziam.recs', recCache);
  if (state.route === 'home') draw(list);
}
/* ---------- Viral page ---------- */
function viewViral(q) {
  return `<section class="viral-hero reveal">
    <div class="viral-glow" aria-hidden="true"></div>
    <div class="hero-eyebrow"><span class="vr-dot"></span>TikTok · Viral Sounds</div>
    <h1>Viral</h1>
    <p class="lede">The best part of every song blowing up on TikTok — the hook, ready to replay. Different from the normal search: only viral sounds.</p>
    <form class="viral-search inline big lg-panel" data-viral-form>${VS_ICON}<input name="q" value="${esc(q || '')}" placeholder="Search viral TikTok sounds" autocomplete="off" aria-label="Search viral TikTok sounds"></form>
  </section>
  <section class="section">
    <div class="section-head"><h2>${q ? 'Viral results' : 'Trending on TikTok'}</h2><div style="display:flex;gap:14px"><button class="link" data-new-viral>New Viral Playlist</button><button class="link" data-play-list="viral">Play All</button></div></div>
    <div id="viral-list"><div class="gs-empty"><span class="spinner"></span></div></div>
  </section>`;
}
async function loadViral(q) {
  let list = [];
  try { list = q ? await searchViral(q) : await viralPool(); } catch {}
  const box = $('#viral-list'); if (!box || state.route !== 'viral') return;
  box.innerHTML = list.length ? tracksHTML(list.slice(0, 60), 'viral') : emptyState(VS_ICON, 'No viral sound found', 'This one isn’t trending on TikTok — try another song or artist, or use the normal search for the full song.');
  markPlaying();
}
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('[data-viral-form]'); if (!f) return;
  e.preventDefault();
  const q = (f.q?.value || '').trim();
  f.q?.blur();
  const h = '#viral' + (q ? '/' + encodeURIComponent(q) : '');
  if (location.hash === h) route(); else location.hash = h;
});
/* ---------- Spotify / Deezer playlist import (full songs) ---------- */
async function importPlaylist(l, linkedId) {
  const svc = SERVICES[l.service]?.name || 'playlist';
  toast(`Importing from ${svc}…`, 2500);
  let d;
  try { d = await readPlaylist(l); } catch { toast('Couldn’t read this playlist — make sure it’s public', 3600); return false; }
  if (!d.songs?.length) { toast('This playlist is empty'); return false; }
  const snap = {}; for (const t of d.songs) snap[t.id] = t;
  const p = { id: uid(), name: d.name || 'Imported Playlist', trackIds: d.songs.map((t) => t.id), createdAt: Date.now(), snap, cover: d.cover, source: l.service, srcUrl: l.url };
  state.playlists.push(p); await db.put('playlists', p);
  if (linkedId) { await db.del('linked', linkedId).catch(() => {}); state.linked = state.linked.filter((x) => x.id !== linkedId); }
  toast(`“${p.name}” imported · ${songs(d.songs.length)} · full length`, 3200);
  location.hash = '#playlist/' + p.id;
  warmFull(d.songs, 3);
  if (l.service === 'spotify') fixCovers(p);
  return true;
}
/** Imported Spotify songs only know the playlist cover — fetch each song's real album art. */
async function fixCovers(p) {
  const ids = p.trackIds.filter((id) => p.snap?.[id] && (!p.snap[id].art || p.snap[id].art === p.cover));
  let i = 0, changed = 0;
  const worker = async () => { while (i < ids.length) { const t = p.snap[ids[i++]]; const c = await coverFor(t); if (c?.art) { t.art = c.art; if (!t.album) t.album = c.album; changed++; } } };
  await Promise.all([worker(), worker()]);
  if (!changed) return;
  await db.put('playlists', p);
  if (state.route === 'playlist' && routeArg === p.id) rerender();
}

/* ============================================================
   GLOBAL SEARCH (morphing liquid-glass bar)
   ============================================================ */
const gs = { el: $('#gsearch'), input: $('#gs-input'), panel: $('#gs-panel'), shell: $('.gs-shell'), token: 0, items: [], kb: -1 };
const SUGGEST = ['Top hits', 'Rap français', 'Afrobeats', 'Chill vibes', 'Rock classics', 'R&B', 'K-Pop', 'Jazz'];
function openSearch() {
  if (gs.el.classList.contains('open')) return;
  gs.el.classList.add('open'); $('#gs-scrim').classList.add('on');
  renderSuggestions(gs.input.value);
}
function closeSearch() {
  gs.el.classList.remove('open'); $('#gs-scrim').classList.remove('on'); gs.input.blur(); gs.kb = -1;
}
function renderSuggestions(q) {
  if (q.trim()) return liveSearch(q);
  const rec = state.recentSearches.slice(0, 6);
  gs.panel.innerHTML = `
    ${rec.length ? `<div class="gs-label"><span>Recent</span><button data-gs-clear-recent>Clear</button></div>
      ${rec.map((r, i) => `<button class="gs-item" style="--i:${i}" data-gs-q="${esc(r)}"><div class="a lg-panel" style="display:grid;place-items:center;border-radius:50%">${I.clock}</div><div class="m"><b>${esc(r)}</b></div></button>`).join('')}` : ''}
    <div class="gs-label"><span>Trending</span></div>
    <div class="gs-chips">${SUGGEST.map((s) => `<button class="chip lg" data-gs-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
  gs.items = $$('.gs-item', gs.panel); gs.kb = -1;
}
const liveSearch = debounce(async (q) => {
  const tok = ++gs.token;
  if (!q.trim()) { renderSuggestions(''); return; }
  const lib = searchLibrary(q).slice(0, 3);
  if (!gs.panel.querySelector('.gs-item')) gs.panel.innerHTML = `<div class="gs-empty"><span class="spinner"></span></div>`;
  let songs = [], artists = [];
  const artistsP = quickArtists(q, 3);
  let drawn = 0;
  const draw = (list, arts) => {
    if (tok !== gs.token) return;
    drawGs(q, mergeSongs(list, [], q).slice(0, 8), arts, lib);
  };
  try {
    [songs, artists] = await Promise.all([
      quickSongs(q, 10, (part) => { if (part.length >= 4 && !drawn++) draw(part, []); }),
      artistsP,
    ]);
  } catch {}
  if (tok !== gs.token) return;
  draw(songs, artists);
  warmFull(mergeSongs(songs, [], q), 3);
}, 160);
function drawGs(q, songs, artists, lib) {
  setList('gs-songs', songs); setList('gs-lib', lib);
  let i = 0;
  const html = [
    artists.length ? `<div class="gs-label"><span>Artists</span></div>` + artists.slice(0, 3).map((a) => `<a class="gs-item" style="--i:${i++}" href="#search/${encodeURIComponent(a.name)}" data-gs-close><div class="a round"><div class="artimg" style="background:${a.pic ? `center/cover url('${esc(a.pic)}')` : gradientFor(a.name)}">${a.pic ? '' : I.user}</div></div><div class="m"><b>${esc(a.name)}</b><small>Artist${a.fans ? ' · ' + fmtFans(a.fans) : ''}</small></div></a>`).join('') : '',
    lib.length ? `<div class="gs-label"><span>In Your Library</span></div>` + lib.map((t) => `<button class="gs-item" style="--i:${i++}" data-play="${esc(t.id)}" data-list="gs-lib" data-gs-close><div class="a">${artHTML(t, 120)}</div><div class="m"><b>${esc(t.title)}</b><small>${esc(t.artist || '')}</small></div></button>`).join('') : '',
    songs.length ? `<div class="gs-label"><span>Songs</span><button data-gs-all>See all</button></div>` + songs.map((t) => `<button class="gs-item" style="--i:${i++}" data-play="${esc(t.id)}" data-list="gs-songs" data-gs-close><div class="a">${artHTML(t, 120)}</div><div class="m"><b>${esc(t.title)}</b><small>Song · ${esc(t.artist)}</small></div><span class="kind">${I.play}</span></button>`).join('') : '',
  ].join('');
  gs.panel.innerHTML = html || `<div class="gs-empty">No results for “${esc(q)}”</div>`;
  hydrateArtistArt(gs.panel);
  gs.items = $$('.gs-item', gs.panel); gs.kb = -1;
}
function fmtFans(n) { return (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : n) + ' fans'; }
function hydrateArtistArt(root) {
  $$('[data-artist-art]', root).forEach(async (el) => { const u = await artistArt(el.dataset.artistArt, el.dataset.name); if (u) { el.innerHTML = ''; el.style.background = `center/cover url('${u}')`; } });
}
function submitSearch(q) {
  q = (q || '').trim(); if (!q) return;
  state.recentSearches = [q, ...state.recentSearches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10);
  store('ziam.searches', state.recentSearches);
  gs.shell.classList.remove('pulse'); void gs.shell.offsetWidth; gs.shell.classList.add('pulse');
  setTimeout(() => { closeSearch(); location.hash = '#search/' + encodeURIComponent(q); }, 260);
}
gs.input.addEventListener('focus', openSearch);
gs.input.addEventListener('input', () => {
  const v = gs.input.value;
  gs.el.classList.toggle('has-text', !!v);
  const ico = $('.gs-ico'); ico.classList.remove('bump'); void ico.offsetWidth; ico.classList.add('bump');
  if (!v.trim()) { gs.token++; renderSuggestions(''); } else liveSearch(v);
});
gs.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); if (gs.kb >= 0 && gs.items[gs.kb]) gs.items[gs.kb].click(); else submitSearch(gs.input.value); }
  else if (e.key === 'Escape') closeSearch();
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!gs.items.length) return;
    gs.kb = (gs.kb + (e.key === 'ArrowDown' ? 1 : -1) + gs.items.length) % gs.items.length;
    gs.items.forEach((x, i) => x.classList.toggle('kb', i === gs.kb)); gs.items[gs.kb].scrollIntoView({ block: 'nearest' });
  }
});
$('#gs-clear').addEventListener('click', async () => {
  gs.input.classList.remove('wipe'); void gs.input.offsetWidth; gs.input.classList.add('wipe');
  gs.panel.classList.add('out'); gs.token++;
  await wait(200);
  gs.input.value = ''; gs.el.classList.remove('has-text');
  await wait(100);
  gs.panel.classList.remove('out'); renderSuggestions(''); gs.input.focus();
});
$('#gs-scrim').addEventListener('click', closeSearch);
gs.panel.addEventListener('click', (e) => {
  const q = e.target.closest('[data-gs-q]');
  if (q) { gs.input.value = q.dataset.gsQ; gs.el.classList.add('has-text'); gs.input.focus(); liveSearch(gs.input.value); return; }
  if (e.target.closest('[data-gs-clear-recent]')) { state.recentSearches = []; store('ziam.searches', []); renderSuggestions(''); return; }
  if (e.target.closest('[data-gs-all]')) { submitSearch(gs.input.value); return; }
  if (e.target.closest('[data-gs-close]')) setTimeout(closeSearch, 60);
});

/* ============================================================
   SEARCH PAGE
   ============================================================ */
function searchLibrary(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  return state.tracks.filter((t) => [t.title, t.artist, t.album].some((x) => (x || '').toLowerCase().includes(q)));
}
function viewSearch() {
  const q = state.searchQ;
  return `
  <h1 class="title">${q ? esc(q) : 'Search'}</h1>
  <p class="lede">${q ? 'Songs from Apple Music, Deezer and Spotify’s catalog — full length.' : 'Find any song, artist or album.'}</p>
  <div class="toolbar">
    <div class="seg lg-panel" id="search-seg">${['top', 'songs', 'artists', 'albums'].map((m) => `<button data-tab="${m}" class="${state.searchTab === m ? 'on' : ''}">${{ top: 'Top Results', songs: 'Songs', artists: 'Artists', albums: 'Albums' }[m]}</button>`).join('')}</div>
    <button class="btn lg sm" data-home="search">${I.search} New Search</button>
  </div>
  <div id="search-results">${q ? `${skeletonRow(6)}` : ''}</div>
  ${q ? '' : `<div class="section-head"><h2>Browse Categories</h2></div><div class="genre-grid">${GENRES.map(([g, a, b]) => `<button class="genre reveal" style="background:linear-gradient(135deg, ${a}, ${b})" data-genre="${esc(g)}">${esc(g)}</button>`).join('')}</div>`}`;
}
let searchCache = { q: null, data: null };
async function runSearchPage(q) {
  const box = $('#search-results'); if (!box || !q) return;
  $('#search-seg')?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.searchTab = b.dataset.tab; $$('#search-seg button').forEach((x) => x.classList.toggle('on', x === b));
    drawSearch();
  });
  const link = parseLink(q);
  if (link && link.service !== 'web') {
    box.innerHTML = `<div class="lg-panel src-card">${svcBadge(link.service)}<div class="meta"><b>${esc(SERVICES[link.service].name)} ${esc(link.kind)}</b><small>${esc(link.url)}</small></div><button class="btn primary lg sm" data-add-link="${esc(link.url)}">${I.plus} Add to Ziam</button></div>`;
    return;
  }
  try {
    if (searchCache.q !== q) {
      const ytP = S.fullSongs ? searchYT(q, 12).catch(() => []) : Promise.resolve([]);
      let shown = false;
      const data = await searchAll(q, (part) => {
        // show the first songs right away; artists & albums fill in when they arrive
        if (shown || part.length < 6 || location.hash !== '#search/' + encodeURIComponent(q)) return;
        shown = true; searchCache = { q: '', data: { songs: mergeSongs(part, [], q), artists: [], albums: [] }, shownQ: q }; drawSearch(q);
      });
      if (!data.songs.length) { await wait(900); data.songs = await searchSongs(q, 40).catch(() => []); }
      data.catalog = data.songs; data.songs = mergeSongs(data.songs, [], q);
      searchCache = { q, data };
      warmFull(data.songs);
      ytP.then((ys) => {
        if (searchCache.q !== q || !ys.length) return;
        const before = searchCache.data.songs.length;
        searchCache.data.songs = mergeSongs(searchCache.data.catalog, ys, q);
        if (searchCache.data.songs.length !== before && state.route === 'search') drawSearch();
      });
    }
    drawSearch();
  } catch { box.innerHTML = emptyState(I.search, 'Search needs internet', 'Check your connection and try again.'); }
}
function drawSearch(qq) {
  const box = $('#search-results'); if (!box || !searchCache.data) return;
  const { songs, artists, albums } = searchCache.data;
  const q = qq || searchCache['q'];
  const lib = searchLibrary(q);
  const tab = state.searchTab;
  if (!songs.length && !artists.length && !albums.length && !lib.length) { box.innerHTML = emptyState(I.search, 'No results', `Nothing found for “${q}”.`); return; }
  let h = '';
  if (tab === 'top') {
    const ta = artists[0];
    const fq = fold(q).replace(/[^a-z0-9]/g, ''), fn = fold(ta?.name).replace(/[^a-z0-9]/g, '');
    const hero = ta && fn && (fq === fn || (fq.length >= 4 && fn.startsWith(fq)) || (fn.length >= 4 && fq.startsWith(fn) && fq.length - fn.length <= 2));
    if (hero) h += artistHero(ta);
    else if (ta) h += `<div class="section-head"><h2>Top Result</h2></div>
      <a class="lg-panel src-card lg" href="#artist/${ta.id}" style="max-width:460px;padding:22px"><div class="src-logo" style="width:96px;height:96px;border-radius:50%"><div class="artimg" data-artist-art="${ta.id}" data-name="${esc(ta.name)}" style="background:${gradientFor(ta.name)}">${I.user}</div></div><div class="meta"><b style="font-size:24px;letter-spacing:-.03em">${esc(ta.name)}</b><small>Artist${ta.genre ? ' · ' + esc(ta.genre) : ''}</small></div></a>`;
    if (lib.length) h += `<div class="section"><div class="section-head"><h2>In Your Library</h2></div>${tracksHTML(lib.slice(0, 5), 's-lib')}</div>`;
    if (songs.length) h += `<div class="section"><div class="section-head"><h2>Songs</h2><button class="link" data-stab="songs">See All</button></div>${tracksHTML(songs.slice(0, 8), 's-songs')}</div>`;
    if (artists.length) h += `<div class="section"><div class="section-head"><h2>Artists</h2></div><div class="row-scroll">${artists.map(artistTile).join('')}</div></div>`;
    if (albums.length) h += `<div class="section"><div class="section-head"><h2>Albums</h2></div><div class="row-scroll">${albums.map(albumTile).join('')}</div></div>`;
  } else if (tab === 'songs') h = tracksHTML([...lib, ...songs], 's-all');
  else if (tab === 'artists') h = artists.length ? `<div class="tile-grid">${artists.map(artistTile).join('')}</div>` : emptyState(I.user, 'No artists', '');
  else h = albums.length ? `<div class="tile-grid">${albums.map(albumTile).join('')}</div>` : emptyState(I.disc, 'No albums', '');
  box.innerHTML = h;
  hydrateArtistArt(box);
  if ($('#a-hero')) loadArtistHero($('#a-hero').dataset.id);
  markPlaying();
}
/** Big, immersive artist header when the search is an artist's name. */
function artistHero(a) {
  return `<section class="a-hero" id="a-hero" data-id="${a.id}">
    <div class="a-hero-bg" id="a-hero-bg" style="background:${gradientFor(a.name)}"></div>
    <div class="a-hero-in">
      <div class="a-hero-pic"><div class="artimg" data-artist-art="${a.id}" data-name="${esc(a.name)}" style="background:${gradientFor(a.name)}">${I.user}</div></div>
      <div class="a-hero-txt">
        <div class="hero-eyebrow">Artist${a.genre ? ' · ' + esc(a.genre) : ''}</div>
        <h1 class="a-hero-name">${esc(a.name)}</h1>
        <p id="a-hero-sub">&nbsp;</p>
        <div class="hero-actions"><button class="btn primary lg" data-play-list="hero-artist">${I.play} Play</button><button class="btn lg" data-shuffle-list="hero-artist">${I.shuffle} Shuffle</button><a class="btn lg" href="#artist/${a.id}">${I.user} Artist Page</a></div>
      </div>
    </div>
  </section>
  <section class="section a-hero-songs"><div class="section-head"><h2>Top Songs</h2></div><div id="hero-songs">${skeletonRow(4)}</div></section>
  <section class="section" id="hero-albums-wrap" hidden><div class="section-head"><h2>Albums</h2></div><div id="hero-albums"></div></section>`;
}
async function loadArtistHero(id) {
  artistArt(id, $('#a-hero .a-hero-name')?.textContent).then((u) => { const bg = $('#a-hero-bg'); if (u && bg) { bg.style.background = `center/cover url('${u}')`; bg.classList.add('in'); } });
  try {
    const d = await artistPage(id);
    if (!$('#a-hero') || $('#a-hero').dataset.id !== String(id)) return;
    $('#a-hero-sub').textContent = [`${songs(d.songs.length)}`, `${d.albums.length} album${d.albums.length === 1 ? '' : 's'}`].join(' · ');
    $('#hero-songs').innerHTML = d.songs.length ? `<div class="hero-grid">${tracksHTML(d.songs.slice(0, 10), 'hero-artist')}</div>` : '';
    if (d.albums.length) { $('#hero-albums').innerHTML = `<div class="row-scroll">${d.albums.map(albumTile).join('')}</div>`; $('#hero-albums-wrap').hidden = false; }
    markPlaying();
  } catch { $('#hero-songs').innerHTML = ''; }
}

/* ============================================================
   ARTIST / ALBUM
   ============================================================ */
function viewArtist() {
  return `<section class="detail reveal" id="artist-head"><div class="detail-bg" id="detail-bg"></div>
    <div class="detail-art round skeleton" id="detail-art"></div>
    <div><div class="hero-eyebrow">Artist</div><h1 id="detail-title">Loading…</h1><p id="detail-sub"></p><div class="hero-actions" id="detail-actions"></div></div></section>
    <section class="section"><div class="section-head"><h2>Top Songs</h2></div><div id="artist-songs">${skeletonRow(4)}</div></section>
    <section class="section"><div class="section-head"><h2>Albums</h2></div><div id="artist-albums"></div></section>`;
}
function svcButtons(t) {
  const l = fullSongLinks(t);
  return `<a class="chip lg" href="${esc(l.spotify)}" target="_blank" rel="noopener"><span class="svc-dot" style="background:#1db954;width:16px;height:16px;border-radius:50%;display:inline-grid;place-items:center;font-size:9px;color:#fff">S</span>Spotify</a>
    <a class="chip lg" href="${esc(l.youtube)}" target="_blank" rel="noopener"><span style="background:#ff0033;width:16px;height:16px;border-radius:50%;display:inline-grid;place-items:center;font-size:8px;color:#fff">▶</span>YouTube Music</a>
    <a class="chip lg" href="${esc(l.apple)}" target="_blank" rel="noopener"><span style="background:#fa2d48;width:16px;height:16px;border-radius:50%;display:inline-grid;place-items:center;font-size:9px;color:#fff">♪</span>Apple Music</a>`;
}
async function loadArtist(id) {
  try {
    const d = await artistPage(id);
    if (state.route !== 'artist') return;
    const name = d.artist.name || d.songs[0]?.artist || 'Artist';
    const art = await artistArt(id, d.artist.name) || d.songs[0]?.art || '';
    $('#detail-title').textContent = name;
    $('#detail-sub').textContent = [d.artist.genre, `${d.songs.length} songs`, `${d.albums.length} albums`].filter(Boolean).join(' · ');
    $('#detail-art').classList.remove('skeleton');
    $('#detail-art').innerHTML = art ? `<div class="artimg" style="background-image:url('${esc(art)}')"></div>` : '';
    $('#detail-bg').style.backgroundImage = art ? `url('${art}')` : '';
    setList('artist', d.songs);
    $('#detail-actions').innerHTML = `<button class="btn primary lg" data-play-list="artist">${I.play} Play</button><button class="btn lg" data-shuffle-list="artist">${I.shuffle} Shuffle</button>${svcButtons({ artist: name, title: '', link: `https://music.apple.com/search?term=${encodeURIComponent(name)}` })}`;
    $('#artist-songs').innerHTML = d.songs.length ? tracksHTML(d.songs, 'artist') : '<p class="lede">No previews available.</p>';
    $('#artist-albums').innerHTML = d.albums.length ? `<div class="row-scroll">${d.albums.map(albumTile).join('')}</div>` : '';
    markPlaying();
  } catch { $('#detail-title').textContent = 'Couldn’t load this artist'; }
}
function viewAlbum() {
  return `<section class="detail reveal"><div class="detail-bg" id="detail-bg"></div>
    <div class="detail-art skeleton" id="detail-art"></div>
    <div><div class="hero-eyebrow">Album</div><h1 id="detail-title">Loading…</h1><p id="detail-sub"></p><div class="hero-actions" id="detail-actions"></div></div></section>
    <section class="section" id="album-songs"></section>`;
}
async function loadAlbum(id) {
  try {
    const d = await albumPage(id);
    if (state.route !== 'album' || !d.album) return;
    const a = d.album;
    $('#detail-title').textContent = a.title;
    $('#detail-sub').innerHTML = `<a href="#artist/${a.artistId}" style="color:var(--text);font-weight:600">${esc(a.artist)}</a> · ${esc([a.genre, a.year, `${d.songs.length} songs`].filter(Boolean).join(' · '))}`;
    $('#detail-art').classList.remove('skeleton');
    $('#detail-art').innerHTML = `<div class="artimg" style="background-image:url('${esc(a.art)}')"></div>`;
    $('#detail-bg').style.backgroundImage = `url('${a.art}')`;
    setList('album', d.songs);
    $('#detail-actions').innerHTML = `<button class="btn primary lg" data-play-list="album">${I.play} Play</button><button class="btn lg" data-shuffle-list="album">${I.shuffle} Shuffle</button>`;
    $('#album-songs').innerHTML = tracksHTML(d.songs, 'album');
    markPlaying();
  } catch { $('#detail-title').textContent = 'Couldn’t load this album'; }
}

/* ============================================================
   LIBRARY / LIKED / PLAYLIST
   ============================================================ */
function groupBy(arr, key, fb) { const m = new Map(); for (const t of arr) { const k = t[key] || fb; if (!m.has(k)) m.set(k, []); m.get(k).push(t); } return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])); }
function fmtLong(sec) { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; }
function libAll() { return [...state.tracks].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)); }
function libBody(tab) {
  const all = libAll();
  let body = '';
  if (tab === 'playlists') {
    body = `<div class="tile-grid">
      <a class="tile" href="#liked"><div class="art"><div class="pl-cover liked-cover">${I.heartFill}</div></div><div class="t1">Liked Songs</div><div class="t2">${songs(state.likes.size)}</div></a>
      ${state.playlists.filter((p) => !p.viral).map(plTile).join('')}
      ${state.linked.map((l) => `<button class="tile" data-linked="${esc(l.id)}"><div class="art">${l.thumb ? `<div class="artimg" style="background-image:url('${esc(l.thumb)}')"></div>` : `<div class="pl-cover" style="background:${SERVICES[l.service]?.color}"><b style="font-size:40px">${SERVICES[l.service]?.glyph}</b></div>`}</div><div class="t1">${esc(l.title)}</div><div class="t2">${esc(SERVICES[l.service]?.name)}</div></button>`).join('')}
      <button class="tile" data-home="newpl"><div class="art lg-panel"><div class="pl-cover" style="color:var(--accent)">${I.plus}</div></div><div class="t1">New Playlist</div><div class="t2">Create</div></button>
    </div>`;
  } else if (tab === 'viral') {
    const vl = state.playlists.filter((p) => p.viral);
    body = `<p class="lede" style="margin:0 0 16px">Playlists of TikTok hooks — the best part of each viral song.</p><div class="tile-grid">
      ${vl.map(plTile).join('')}
      <button class="tile" data-new-viral><div class="art lg-panel"><div class="pl-cover vr-cover">${I.plus}</div></div><div class="t1">New Viral Playlist</div><div class="t2">TikTok hooks</div></button>
      <a class="tile" href="#viral"><div class="art"><div class="pl-cover vr-cover">${VS_ICON}</div></div><div class="t1">Viral Sounds</div><div class="t2">Find TikTok hooks</div></a>
    </div>`;
  } else if (tab === 'songs') {
    body = all.length ? `<div class="toolbar"><div style="display:flex;gap:8px"><button class="btn primary lg sm" data-play-list="lib">${I.play} Play</button><button class="btn lg sm" data-shuffle-list="lib">${I.shuffle} Shuffle</button></div><span class="lede" style="margin:0">${songs(all.length)}</span></div>${tracksHTML(all, 'lib')}`
      : emptyState(I.note, 'No songs yet', 'Like songs from Search, or import your own files (MP3, M4A, WAV, FLAC…).', `<button class="btn primary lg" data-home="search">${I.search} Search Music</button><button class="btn lg" data-home="import">${I.import} Import Files</button>`);
  } else {
    const key = tab === 'albums' ? 'album' : 'artist';
    const groups = groupBy(all, key, tab === 'albums' ? 'Unknown Album' : 'Unknown Artist');
    body = groups.length ? `<div class="tile-grid">${groups.map(([name, ts]) => { setList(`g:${key}:${name}`, ts);
      return `<button class="tile ${tab === 'artists' ? 'round' : ''}" data-play="${esc(ts[0].id)}" data-list="g:${key}:${esc(name)}"><div class="art">${artHTML(ts.find(artUrl) || ts[0])}<span class="play-fab lg">${I.play}</span></div><div class="t1">${esc(name)}</div><div class="t2">${songs(ts.length)}</div></button>`; }).join('')}</div>`
      : emptyState(I.note, 'Nothing here yet', 'Songs you like or import will appear here.');
  }
  return body;
}
function viewLibrary() {
  const tab = state.libTab;
  const all = libAll(), liked = likedTracks();
  setList('lib', all); setList('liked', liked);
  const recent = state.recent.slice(0, 14); setList('recent', recent);
  const covers = [...new Set([...state.recent, ...liked, ...all].map(artUrl).filter(Boolean))].slice(0, 12);
  while (covers.length && covers.length < 12) covers.push(covers[covers.length % Math.max(1, covers.length)]);
  const total = all.reduce((a, t) => a + (t.fullDuration || t.duration || 0), 0);
  const playKey = all.length ? 'lib' : 'liked';
  const stack = liked.filter(artUrl).slice(0, 3);
  return `
  <section class="lib-hero reveal">
    <div class="lib-hero-bg" id="lib-hero-bg"></div>
    ${covers.length ? `<div class="lib-mosaic" aria-hidden="true">${covers.map((u, i) => `<div class="m" style="--i:${i};background-image:url('${esc(sized(u, 300))}')"></div>`).join('')}</div>` : `<div class="lib-mosaic empty" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<div class="m" style="--i:${i};background:${gradientFor('z' + i)}"></div>`).join('')}</div>`}
    <div class="lib-hero-txt">
      <div class="hero-eyebrow">Your Library</div>
      <h1>Library</h1>
      <p><span>${songs(all.length)}</span> · <span>${state.playlists.filter((p) => !p.viral).length} playlist${state.playlists.filter((p) => !p.viral).length === 1 ? '' : 's'}</span>${total ? ` · <span>${fmtLong(total)}</span>` : ''}</p>
      <div class="hero-actions">
        <button class="btn primary lg" data-play-list="${playKey}">${I.play} Play</button>
        <button class="btn lg" data-shuffle-list="${playKey}">${I.shuffle} Shuffle</button>
        <button class="btn lg" data-home="newpl">${I.plus} Playlist</button>
        <button class="btn lg" data-home="import">${I.import} Import</button>
      </div>
    </div>
  </section>

  <section class="section reveal">
    <div class="lib-shelf">
      <a class="lib-liked" href="#liked">
        <span class="hz">${I.heartFill}</span>
        ${stack.length ? `<div class="stack">${stack.map((t) => `<div class="c" style="background-image:url('${esc(sized(artUrl(t), 200))}')"></div>`).join('')}</div>` : ''}
        <b>Liked Songs</b><small>${songs(liked.length)}</small>
      </a>
      ${state.playlists.filter((p) => !p.viral).slice(0, 7).map((p) => { const ts = p.trackIds.map(findTrack).filter(Boolean); const a = ts.find(artUrl);
        return `<a class="tile lib-pl" href="#playlist/${esc(p.id)}"><div class="art">${a ? artHTML(a) : `<div class="pl-cover" style="background:${gradientFor(p.name)}">${I.list}</div>`}</div><div class="t1">${esc(p.name)}</div><div class="t2">${songs(p.trackIds.length)}</div></a>`; }).join('')}
      <button class="tile lib-pl" data-home="newpl"><div class="art lg-panel"><div class="pl-cover" style="color:var(--accent)">${I.plus}</div></div><div class="t1">New Playlist</div><div class="t2">Create your own</div></button>
    </div>
  </section>

  ${recent.length ? `<section class="section reveal"><div class="section-head"><h2>Jump Back In</h2></div>
    <div class="row-scroll">${recent.map((t) => tile(t, 'recent')).join('')}</div></section>` : ''}

  <section class="section reveal">
    <div class="toolbar"><div class="seg lg-panel" id="lib-seg">${['songs', 'playlists', 'viral', 'artists', 'albums'].map((t) => `<button data-tab="${t}" class="${tab === t ? 'on' : ''}">${t === 'viral' ? 'Viral' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
    <div id="lib-body">${libBody(tab)}</div>
  </section>`;
}
/** Soft, pre-blurred cover behind the Library title. */
function loadLibrary() {
  const u = artUrl(state.recent[0]) || artUrl(likedTracks()[0]) || artUrl(state.tracks[0]);
  if (!u) return;
  blurredArt(sized(u, 100) || u).then((b) => { const bg = $('#lib-hero-bg'); if (bg && b) { bg.style.backgroundImage = `url('${b}')`; bg.classList.add('img'); } });
}
function collectionHeader(kind, title, sub, cover, key, actions = '') {
  return `<section class="detail reveal"><div class="detail-bg" style="${cover.bg ? `background-image:url('${esc(cover.bg)}')` : `background:${cover.grad}`}"></div>
    <div class="detail-art" data-tilt="10">${cover.html}</div>
    <div><div class="hero-eyebrow">${kind}</div><h1>${esc(title)}</h1><p>${esc(sub)}</p>
    <div class="hero-actions"><button class="btn primary lg" data-play-list="${key}">${I.play} Play</button><button class="btn lg" data-shuffle-list="${key}">${I.shuffle} Shuffle</button>${actions}</div></div></section>`;
}
function viewLiked() {
  const ts = likedTracks();
  setList('liked', ts);
  const dur = ts.reduce((a, t) => a + (t.fullDuration || t.duration || 0), 0);
  return collectionHeader('Playlist', 'Liked Songs', `${songs(ts.length)} · ${fmtTime(dur)}`, { grad: 'linear-gradient(135deg,#ff375f,#5e5ce6)', html: `<div class="pl-cover liked-cover">${I.heartFill}</div>` }, 'liked')
    + `<section class="section">${ts.length ? tracksHTML(ts, 'liked') : emptyState(I.heart, 'No liked songs yet', 'Tap the heart on any song to save it here.', `<button class="btn primary lg" data-home="search">${I.search} Find Music</button>`)}</section>`;
}
function viewPlaylist(id) {
  const p = state.playlists.find((x) => x.id === id);
  if (!p) return emptyState(I.list, 'Playlist not found', '', '<a class="btn lg" href="#library">Back to Library</a>');
  const ts = p.trackIds.map(findTrack).filter(Boolean);
  const arts = ts.filter(artUrl).slice(0, 4);
  const html = p.cover && !p.viral ? `<div class="artimg" style="background-image:url('${esc(p.cover)}')"></div>` : arts.length >= 4 ? `<div style="display:grid;grid-template-columns:1fr 1fr;width:100%;height:100%">${arts.map((t) => artHTML(t)).join('')}</div>` : arts.length ? artHTML(arts[0]) : `<div class="pl-cover" style="background:${gradientFor(p.name)}">${I.list}</div>`;
  const key = 'pl:' + p.id;
  return collectionHeader(p.viral ? 'Viral Playlist' : p.source === 'spotify' ? 'From Spotify · Full songs' : p.source === 'deezer' ? 'From Deezer · Full songs' : 'Playlist', p.name, `${songs(ts.length)} · ${fmtTime(ts.reduce((a, t) => a + (t.fullDuration || t.duration || 0), 0))}`, { bg: artUrl(arts[0]), grad: gradientFor(p.name), html }, key,
    `<button class="btn lg" data-pl-rename="${esc(p.id)}">${I.edit}</button><button class="btn lg danger" data-pl-delete="${esc(p.id)}">${I.trash}</button>`)
    + `<section class="section">${ts.length ? tracksHTML(ts, key, key) : p.viral ? emptyState(VS_ICON, 'No viral sounds yet', 'Use the ••• menu on any viral sound to add it here.', `<a class="btn primary lg" href="#viral">${I.search} Find Viral Sounds</a>`) : emptyState(I.note, 'This playlist is empty', 'Use the ••• menu on any song to add it here.', `<button class="btn primary lg" data-home="search">${I.search} Find Music</button>`)}</section>`;
}

/* ============================================================
   SOUND LAB
   ============================================================ */
const F = {
  db: (v) => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB', pct: (v) => Math.round(v * 100) + '%', x: (v) => (+v).toFixed(2) + '×',
  st: (v) => (v > 0 ? '+' : '') + (+v) + ' st', s: (v) => (+v).toFixed(1) + ' s', hz: (v) => (+v).toFixed(2) + ' Hz', w: (v) => v == 0 ? 'Mono' : Math.round(v * 100) + '%',
};
const KF = { boost: F.pct, karaoke: F.pct, subBass: F.db, spatial: F.pct, preamp: F.db, bass: F.db, treble: F.db, speed: F.x, pitch: F.st, reverb: F.pct, room: F.s, width: F.w, eightD: F.pct, eightDRate: F.hz };
const knob = (id, label, min, max, step, val) => `<div class="knob"><label for="k-${id}">${label}</label><input class="range" type="range" id="k-${id}" data-k="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="o-${id}">${KF[id](val)}</output></div>`;
const sw = (id, on) => `<label class="switch"><input type="checkbox" data-sw="${id}" ${on ? 'checked' : ''}><span></span></label>`;
const tog = (id, on, t, sub) => `<div class="toggle-row"><div class="lbl"><b>${t}</b><small>${sub}</small></div>${sw(id, on)}</div>`;
function viewSound() {
  const s = engine.s, fq = (f) => (f >= 1000 ? f / 1000 + 'k' : f);
  return `
  <h1 class="title">Sound Lab</h1><p class="lede">Shape every detail of your sound. Changes apply instantly.</p>
  ${fxLockHTML()}
  <div class="lab${COARSE && !HAS_NATIVE_FX && state.mode === 'full' && state.current ? ' locked' : ''}">
    <div class="card span-12 reveal spk-card">
      <h3><span class="t"><i style="background:linear-gradient(135deg,#bf5af2,#ff375f)">${I.wave}</i>Speaker Map</span><small class="sub" style="margin:0">Touch any control below — the speakers light up where the sound changes</small></h3>
      <div id="spk-main">${speakerMapHTML(spkDevice())}</div>
    </div>
    <div class="card span-12 reveal">
      <h3><span class="t"><i style="background:linear-gradient(135deg,#30d158,#0a84ff)">${I.sparkle}</i>Audio Quality</span></h3>
      <p class="sub">From lowest to highest. Applies to your own files and Viral sounds${state.mode === 'full' ? ' — full songs stream at YouTube’s own quality' : ''}.</p>
      <div class="q-ladder" id="q-ladder">${QUALITY.map((q, i) => `<button class="q-step lg-panel lg ${s.quality === q.id ? 'on' : ''}" data-quality="${q.id}" style="--i:${i}"><span class="q-bars">${[0, 1, 2, 3, 4].map((k) => `<i class="${k <= i ? 'f' : ''}"></i>`).join('')}</span><b>${q.name}</b><small>${q.desc}</small></button>`).join('')}</div>
      <p class="sub" style="margin:12px 0 0">True lossless needs lossless files — import FLAC, WAV or ALAC.</p>
    </div>
    <div class="card span-12 reveal hp-card ${s.headphones ? 'on' : ''}">
      <div class="lab-master">
        <div class="big-toggle">${sw('headphones', s.headphones)}<div><b style="font-size:17px">Headphone Mode</b><div class="sub" style="margin:0">Headphones connected? Unlocks deep bass, spatial audio and true 3D 8D.</div></div></div>
        <div class="hp-ico">${I.headphones}</div>
      </div>
      <div class="hp-body">
        <div class="chips" style="margin:6px 0 16px">${Object.keys(HP_PRESETS).map((k) => `<button class="chip lg" data-hp-preset="${esc(k)}">${esc(k)}</button>`).join('')}</div>
        <div class="knob-row">${knob('subBass', 'Deep Bass', 0, 24, 0.5, s.subBass)}${knob('spatial', 'Spatial Audio', 0, 1, 0.01, s.spatial)}${knob('eightD', '3D 8D Audio', 0, 1, 0.01, s.eightD)}${knob('bass', 'Bass', -12, 24, 0.5, s.bass)}</div>
      </div>
    </div>
    <div class="card span-12 reveal lab-master">
      <div class="big-toggle">${sw('enabled', s.enabled)}<div><b style="font-size:17px">Audio Effects</b><div class="sub" style="margin:0" id="fx-status"></div><button class="btn sm" id="fx-allow" style="margin-top:8px" ${nativeFX.state === 'denied' ? '' : 'hidden'}>Open System Settings</button></div></div>
      <div class="meter" id="meter">${'<i></i>'.repeat(24)}</div>
      <div class="chips" style="width:100%">${Object.keys(FX_PRESETS).map((k) => `<button class="chip lg ${state.fxPreset === k ? 'on' : ''}" data-fx-preset="${esc(k)}">${esc(k)}</button>`).join('')}<button class="chip lg" id="fx-reset">↺ Reset All</button></div>
    </div>
    <div class="card span-8 reveal">
      <h3><span class="t"><i style="background:#0a84ff">${I.sliders}</i>Equalizer</span>
        <select class="field" id="eq-preset" style="width:auto;padding:8px 34px 8px 14px;font-size:13px;border-radius:999px">${Object.keys(EQ_PRESETS).map((k) => `<option ${s.eqPreset === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}<option ${s.eqPreset === 'Custom' ? 'selected' : ''}>Custom</option></select></h3>
      <p class="sub">10-band graphic equalizer, ±12 dB.</p>
      <div class="eq-wrap"><canvas class="eq-curve" id="eq-curve"></canvas>
        <div class="eq">${EQ_FREQS.map((f, i) => `<div class="band"><span class="val" id="eqv-${i}">${s.eq[i] > 0 ? '+' : ''}${(+s.eq[i]).toFixed(1)}</span><input type="range" min="-12" max="12" step="0.5" value="${s.eq[i]}" data-eq="${i}" aria-label="${f} Hz" /><span class="f">${fq(f)}</span></div>`).join('')}</div></div>
      <div class="knob-row" style="margin-top:8px">${knob('preamp', 'Preamp', -12, 12, 0.5, s.preamp)}</div>
    </div>
    <div class="card span-4 reveal">
      <h3><span class="t"><i style="background:#ff375f">${I.wave}</i>Tone</span></h3><p class="sub">Bass, treble and clarity.</p>
      <div class="knob-row">${knob('bass', 'Bass', -12, 24, 0.5, s.bass)}${knob('treble', 'Treble', -12, 12, 0.5, s.treble)}</div>
      ${tog('clear', s.clear, 'Clear Sound', 'Crisper vocals and detail')}${tog('normalize', s.normalize, 'Volume Normalizer', 'Evens out loud & quiet parts')}${tog('lofi', s.lofi, 'Lo-Fi Filter', 'Warm, vintage tone')}
    </div>
    <div class="card span-6 reveal">
      <h3><span class="t"><i style="background:linear-gradient(135deg,#ff9f0a,#ff375f)">${I.bolt}</i>Loudness</span></h3><p class="sub">Louder than the normal maximum — a limiter keeps it clean.</p>
      <div class="knob-row">${knob('boost', 'Volume Boost', 1, 3, 0.05, s.boost || 1)}</div>
      <div class="chips" style="margin-top:14px">${[1, 1.5, 2, 2.5, 3].map((v) => `<button class="chip lg ${Math.abs((s.boost || 1) - v) < 0.01 ? 'on' : ''}" data-boost="${v}">${v * 100}%</button>`).join('')}</div>
    </div>
    <div class="card span-6 reveal">
      <h3><span class="t"><i style="background:linear-gradient(135deg,#5e5ce6,#bf5af2)">${I.mic}</i>Karaoke</span></h3><p class="sub">Turns the singer down, keeps the music — sing over it.</p>
      <div class="knob-row">${knob('karaoke', 'Remove Vocals', 0, 1, 0.01, s.karaoke || 0)}</div>
      <div class="chips" style="margin-top:14px"><button class="chip lg" data-kara-open>${I.lyrics} Karaoke with lyrics</button></div>
    </div>
    <div class="card span-6 reveal">
      <h3><span class="t"><i style="background:#ff9f0a">${I.bolt}</i>Speed & Pitch</span></h3><p class="sub" id="pitch-note">Change tempo and key independently.</p>
      <div class="knob-row">${knob('speed', 'Speed', 0.5, 2, 0.01, s.speed)}${knob('pitch', 'Pitch', -12, 12, 1, s.pitch)}</div>
      <div class="chips" style="margin-top:14px">${[0.75, 0.85, 1, 1.15, 1.25, 1.5].map((v) => `<button class="chip lg ${Math.abs(s.speed - v) < 0.001 ? 'on' : ''}" data-speed="${v}">${v}×</button>`).join('')}</div>
      ${tog('linkPitch', s.linkPitch, 'Vinyl Mode', 'Speed also changes pitch (Nightcore / Slowed)')}
    </div>
    <div class="card span-6 reveal">
      <h3><span class="t"><i style="background:#bf5af2">${I.hall}</i>Reverb & Space</span></h3><p class="sub">Room, width and immersive 8D.</p>
      <div class="knob-row">${knob('reverb', 'Reverb', 0, 1, 0.01, s.reverb)}${knob('room', 'Room Size', 0.4, 6, 0.1, s.room)}${knob('width', 'Stereo Width', 0, 2, 0.01, s.width)}${knob('eightD', '8D Audio', 0, 1, 0.01, s.eightD)}${knob('eightDRate', '8D Speed', 0.03, 0.6, 0.01, s.eightDRate)}</div>
    </div>
  </div>`;
}
function fullSongStatus() {
  if (!engine.s.enabled) return 'Bypassed — you hear the original audio';
  if (!HAS_NATIVE_FX) return ON_MAC ? 'Full song · volume and speed change live. For bass, equalizer and effects on full songs, use the Ziam app for Mac.' : 'Full song · volume and speed change live. Bass and effects shape your own files and Viral sounds.';
  const where = nativeFX.out === 'speakers' ? ' · tuned for the Mac speakers' : nativeFX.out === 'headphones' ? ' · tuned for headphones' : '';
  return nativeFX.state === 'on' ? 'Ziam Sound Engine · every setting shapes the whole song live' + where
    : nativeFX.state === 'denied' ? 'Allow Ziam in System Settings › Privacy & Security › Screen & System Audio Recording (System Audio Only) to shape full songs.'
    : nativeFX.state === 'error' ? 'The sound engine couldn’t attach to this song — original sound playing. It will retry on the next song.'
    : 'Ziam Sound Engine · ready — it starts as soon as you change a setting' + where;
}
window.addEventListener('ziamfx', () => { const el = $('#fx-status'); if (el && state.mode === 'full') el.textContent = fullSongStatus(); const b = $('#fx-allow'); if (b) b.hidden = nativeFX.state !== 'denied'; });
function bindSound() {
  const v = $('#view-sound');
  const status = () => {
    const el = $('#fx-status'); if (!el) return;
    el.textContent = state.mode === 'full' ? fullSongStatus() : !engine.s.enabled ? 'Bypassed — you hear the original audio' : engine.active === engine.raw ? 'This stream blocks processing — effects paused for it' : engine.ctx ? 'Active' : 'Activates when playback starts';
    if (engine.ctx && engine.ctx.audioWorklet === undefined) $('#pitch-note').textContent = 'Key change needs HTTPS — use Vinyl Mode here.';
  };
  status();
  const commit = (patch, keep) => {
    engine.apply(patch); saveSound();
    if (!keep) { state.fxPreset = null; $$('[data-fx-preset]').forEach((b) => b.classList.remove('on')); }
    drawEQ(); status(); syncQuickChips(); applySpeedToYT();
  };
  v.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.eq != null) {
      const eq = [...engine.s.eq]; eq[+t.dataset.eq] = +t.value;
      $('#eqv-' + t.dataset.eq).textContent = (t.value > 0 ? '+' : '') + (+t.value).toFixed(1);
      $('#eq-preset').value = 'Custom'; commit({ eq, eqPreset: 'Custom' });
    } else if (t.dataset.k) {
      $('#o-' + t.dataset.k).textContent = KF[t.dataset.k](t.value); paintRange(t); commit({ [t.dataset.k]: +t.value });
      spk.setFocus(focusFor(t.dataset.k)); showHud();
      if (t.dataset.k === 'karaoke') { $('#np').classList.toggle('karaoke', +t.value > 0); if (+t.value > 0) S.karaokeLvl = +t.value; syncKaraBar(); }
    }
  });
  v.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.sw) {
      commit({ [t.dataset.sw]: t.checked, ...(t.dataset.sw === 'headphones' && t.checked ? { enabled: true } : {}) }, t.dataset.sw === 'enabled' || t.dataset.sw === 'headphones');
      spk.setFocus(focusFor(t.dataset.sw)); showHud();
      if (t.dataset.sw === 'headphones') { S.spkDevice = t.checked ? 'hp' : defaultDevice(); saveSettings(); toast(t.checked ? 'Headphone Mode on 🎧' : 'Headphone Mode off', 1500); rerender(); }
    }
    if (t.id === 'eq-preset' && EQ_PRESETS[t.value]) { commit({ eq: EQ_PRESETS[t.value], eqPreset: t.value }); rerender(); }
  });
  v.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speed]'); if (sp) { commit({ speed: +sp.dataset.speed }); rerender(); }
    const bo = e.target.closest('[data-boost]'); if (bo) { commit({ boost: +bo.dataset.boost, enabled: true }); spk.setFocus('volume'); rerender(); }
    const dev = e.target.closest('[data-spk-dev]'); if (dev) { S.spkDevice = dev.dataset.spkDev; saveSettings(); $('#spk-main').innerHTML = speakerMapHTML(spkDevice()); $('#spk-hud') && ($('#spk-hud').innerHTML = speakerMapHTML(spkDevice(), true)); }
    if (e.target.closest('[data-kara-open]')) { setKaraoke(true); }
    if (e.target.closest('[data-fx-switch]')) toggleSongMode().then(() => state.route === 'sound' && rerender());
    const q = e.target.closest('[data-quality]');
    if (q && q.dataset.quality !== engine.s.quality) {
      $$('#q-ladder .q-step').forEach((b) => b.classList.toggle('on', b === q));
      engine.setQuality(q.dataset.quality).then(() => { saveSound(); toast(`Quality: ${QUALITY.find((x) => x.id === q.dataset.quality).name}`, 1500); });
    }
    const hp = e.target.closest('[data-hp-preset]');
    if (hp) { commit({ ...HP_PRESETS[hp.dataset.hpPreset], enabled: true }); spk.setFocus(hp.dataset.hpPreset === 'Bass Head' ? 'bass' : 'space'); toast(hp.dataset.hpPreset + ' 🎧', 1400); rerender(); }
    if (e.target.closest('#fx-allow')) { window.webkit?.messageHandlers?.ziamfx?.postMessage(JSON.stringify({ cmd: 'privacy' })); return; }
    if (e.target.closest('#fx-reset')) { applyFxPreset('Studio', true); engine.apply({ preamp: 0, eightDRate: 0.15, room: 2.2, normalize: false }); saveSound(); state.fxPreset = null; rerender(); toast('Sound reset'); }
  });
  drawEQ();
}
/* ---------- speaker map ---------- */
const spk = new SpeakerMaps();
const spkDevice = () => S.spkDevice || (engine.s.headphones ? 'hp' : defaultDevice());
let hudTimer = 0;
function showHud() {
  const main = $('#spk-main');
  if (main) { const r = main.getBoundingClientRect(); if (r.bottom > 80 && r.top < innerHeight - 120) return; }
  let hud = $('#spk-hud');
  if (!hud) { hud = document.createElement('div'); hud.id = 'spk-hud'; hud.className = 'spk-hud lg-panel'; document.body.appendChild(hud); }
  if (hud.dataset.dev !== spkDevice()) { hud.innerHTML = speakerMapHTML(spkDevice(), true); hud.dataset.dev = spkDevice(); }
  hud.classList.add('on'); clearTimeout(hudTimer);
  hudTimer = setTimeout(() => hud.classList.remove('on'), 2600);
}
/** The YouTube player's audio can't be processed — say so plainly where it matters. */
function fxLockHTML() {
  if (IN_APP && state.mode === 'full' && state.current) return `<div class="fx-lock lg-panel reveal"><div class="fx-lock-ico">🎧</div><div><b>${tr('Apple Music songs use your iPhone’s sound')}</b><small>${tr('Apple doesn’t let any app reshape Apple Music songs. For more bass: iPhone Settings › Apps › Music › EQ › Bass Booster. For the best quality: Settings › Apps › Music › Audio Quality › Lossless. Everything here works on Viral sounds and your own files.')}</small></div></div>`;
  if (!COARSE || HAS_NATIVE_FX || state.mode !== 'full' || !state.current) return '';
  return `<div class="fx-lock lg-panel reveal"><div class="fx-lock-ico">🔒</div><div><b>Full songs can’t be reshaped on iPhone</b><small>On iPhone, YouTube plays full songs in its own sealed player: Safari doesn’t let any website change their bass, equalizer or volume. Every setting here works on Viral sounds and your own files.</small></div></div>`;
  // eslint-disable-next-line no-unreachable
  if (state.mode !== 'full' || !state.current) return '';
  const canSwitch = state.current.kind === 'preview';
  return `<div class="fx-lock lg-panel reveal"><div class="fx-lock-ico">🔒</div><div><b>Effects can’t reach this song right now</b><small>“${esc(state.current.title)}” plays full-length inside YouTube’s official player, and its sound is sealed — no app can boost its bass, change its volume past 100% or remove its vocals. ${canSwitch ? 'Switch to the effects version (30-second preview) or import your own file to hear every effect.' : 'Import your own file of this song to hear every effect on the whole song.'}</small></div>${canSwitch ? `<button class="btn primary lg sm" data-fx-switch>${I.sliders} Play with effects</button>` : `<button class="btn lg sm" data-home="import">${I.import} Import</button>`}</div>`;
}
function needFx(what) {
  return true; // settings always apply straight away — no prompt, never a short preview
  // eslint-disable-next-line no-unreachable
  if (state.mode !== 'full') return true;
  const t = state.current;
  if (t?.kind === 'preview') confirmSheet(`${what} needs the effects version`, 'Full songs play inside YouTube’s official player and their sound is sealed — no app can change it. Play this song’s 30-second preview with every effect instead? (Your own imported files get effects on the whole song.)', 'Play with effects', () => toggleSongMode());
  else toast(`${what} can’t reach YouTube songs — effects work on previews and your own files`, 3800);
  return false;
}
/* ---------- karaoke ---------- */
function setKaraoke(on) {
  engine.apply({ karaoke: on ? (S.karaokeLvl || 0.85) : 0, enabled: true }); saveSound();
  $('#np').classList.toggle('karaoke', on); syncQuickChips(); syncKaraBar();
  if (on) { if (!$('#np').classList.contains('open')) openNP('lyrics'); else setPane('lyrics'); needFx('Karaoke'); toast('Karaoke on 🎤 — slide “Vocals” to taste', 2000); }
}
function syncKaraBar() {
  const k = engine.s.karaoke || 0, v = $('#kara-vol');
  $('#np').classList.toggle('karaoke', k > 0);
  if (v) { v.value = 1 - k; paintRange(v); $('#kara-out').textContent = Math.round((1 - k) * 100) + '%'; }
}
function drawEQ() {
  const c = $('#eq-curve'); if (!c) return;
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  const vals = engine.s.eq.map((g, i) => g + (i < 2 ? engine.s.bass * (i ? 0.6 : 1) : 0) + (i > 7 ? engine.s.treble * (i === 9 ? 1 : 0.6) : 0));
  const n = vals.length, colW = w / n;
  const pts = vals.map((g, i) => [colW * i + colW / 2, 30 + (1 - (Math.max(-15, Math.min(15, g)) + 15) / 30) * 160]);
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0a84ff';
  x.beginPath(); x.moveTo(0, pts[0][1]);
  for (let i = 0; i < n; i++) { const [px, py] = pts[i], pr = i ? pts[i - 1] : [0, pts[0][1]], cx = (pr[0] + px) / 2; x.bezierCurveTo(cx, pr[1], cx, py, px, py); }
  x.lineTo(w, pts[n - 1][1]);
  x.lineWidth = 2.5; x.strokeStyle = acc; x.shadowColor = acc; x.shadowBlur = 14; x.stroke();
  x.lineTo(w, h); x.lineTo(0, h); x.closePath();
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, acc + '55'); g.addColorStop(1, acc + '00');
  x.shadowBlur = 0; x.fillStyle = g; x.globalAlpha = 0.5; x.fill(); x.globalAlpha = 1;
}
window.addEventListener('resize', () => drawEQ());
function applyFxPreset(name, silent) {
  const p = { ...FX_PRESETS.Studio, ...FX_PRESETS[name] };
  if (p.eqPreset && EQ_PRESETS[p.eqPreset]) p.eq = [...EQ_PRESETS[p.eqPreset]];
  engine.apply({ ...p, enabled: true }); saveSound(); applySpeedToYT();
  state.fxPreset = name === 'Studio' ? null : name;
  $$('[data-fx-preset]').forEach((b) => b.classList.toggle('on', b.dataset.fxPreset === state.fxPreset));
  syncQuickChips();
  if (!silent) toast(`${name} on`);
  if (state.route === 'sound') rerender();
}

/* ============================================================
   SETTINGS
   ============================================================ */
const row = (t, sub, ctl) => `<div class="set-row"><div class="lbl"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="ctl">${ctl}</div></div>`;
const sSwitch = (k) => `<label class="switch"><input type="checkbox" data-set="${k}" ${S[k] ? 'checked' : ''}><span></span></label>`;
const sRange = (k, min, max, step) => `<input type="range" class="range" min="${min}" max="${max}" step="${step}" value="${S[k]}" data-range="${k}">`;
function viewSettings(arg) {
  const th = theme();
  const wpOpt = (name, pv, label = name) => `<button class="wp-opt ${S.wallpaper === name ? 'on' : ''}" data-wp="${esc(name)}"><div class="pv" style="${pv}">${''}</div>${esc(label)}</button>`;
const cats = [
    { id: 'sound', icon: I.sliders, c: '#ff375f', name: 'Sound', sub: 'Sound Lab, quality, sound engine', html: `    <div class="card group reveal">
      <h3>${I.sliders} Sound</h3>
      ${row('Sound Lab', 'Equalizer, bass, headphone modes, reverb, speed…', `<a class="btn primary lg sm" href="#sound">${I.sliders} Open</a>`)}
      ${row('Audio Quality', 'Low → Lossless', `<a class="btn lg sm" href="#sound">${esc(QUALITY.find((q) => q.id === engine.s.quality)?.name || 'High')}</a>`)}
      ${row('Ziam Sound Engine', HAS_NATIVE_FX ? 'Bass, equalizer, boost and effects on full songs' : ON_MAC && !IN_MAC_APP ? 'Bass and effects on full songs need the Ziam app for Mac' : 'Bass and effects shape your own files and Viral sounds', HAS_NATIVE_FX ? `<span style="color:var(--accent);font-weight:700">${nativeFX.state === 'denied' ? '⚠︎' : '✓'}</span>` : ON_MAC && !IN_MAC_APP ? `<a class="btn lg sm" href="${MAC_DL}">${I.download} Mac app</a>` : '')}
    </div>` },
    { id: 'playback', icon: I.headphones, c: '#ff9f0a', name: 'Playback & Lyrics', sub: 'Video or cover, autoplay, lyrics', html: `    <div class="card group reveal">
      <h3>${I.headphones} Playback & Lyrics</h3>
      ${row('Now Playing Shows', 'For full songs: the music video, or only the album cover', `<div class="seg lg-panel" data-seg="npView">${[['video', 'Video'], ['cover', 'Album Cover']].map(([v, n]) => `<button data-v="${v}" class="${S.npView === v ? 'on' : ''}">${n}</button>`).join('')}</div>`)}
      ${row('YouTube API Key', 'Optional — makes finding full songs faster and more reliable (free at console.cloud.google.com)', `<input class="field" style="width:220px;padding:9px 14px" data-text="ytKey" value="${esc(S.ytKey)}" placeholder="AIza…" autocomplete="off" spellcheck="false">`)}
      ${row('Autoplay', 'Keep playing the next song', sSwitch('autoplay'))}
      ${row('Find Lyrics Online', 'From LRCLIB, the open lyrics library', sSwitch('onlineLyrics'))}
    </div>` },
    { id: 'wallpaper', icon: I.image, c: '#30b0c7', name: 'Wallpaper', sub: 'Ziam Eclipse, colors, your photo', html: `    <div class="card group reveal">
      <h3>${I.image} Wallpaper</h3>
      <div class="wp-grid">
        ${Object.entries(WALLPAPERS).map(([k, v]) => k === 'Ziam Eclipse'
          ? `<button class="wp-opt wp-opt-ziam ${S.wallpaper === k ? 'on' : ''}" data-wp="${k}"><div class="pv"><i class="r1"></i><i class="r2"></i><img src="icons/icon-192.png" alt=""></div><span>Ziam Eclipse</span><small>Exclusive</small></button>`
          : wpOpt(k, `background:linear-gradient(150deg, ${v[th].join(',')})`)).join('')}
        <button class="wp-opt ${S.wallpaper === 'Custom' ? 'on' : ''}" data-wp="Custom"><div class="pv" style="background:linear-gradient(150deg, ${S.wpCustom.join(',')})">${I.palette}</div>Custom Colors</button>
        <button class="wp-opt ${S.wallpaper === 'Album Art' ? 'on' : ''}" data-wp="Album Art"><div class="pv" style="background:${artUrl(state.current) ? `center/cover url('${esc(artUrl(state.current))}')` : 'linear-gradient(135deg,#ff375f,#5e5ce6)'}">${I.disc}</div>Album Art</button>
        <button class="wp-opt ${S.wallpaper === 'Photo' ? 'on' : ''}" data-wp="Photo"><div class="pv" style="background:${state.wallpaperUrl ? `center/cover url('${state.wallpaperUrl}')` : 'rgba(255,255,255,.08)'}">${I.image}</div>Your Photo</button>
      </div>
      ${row('Custom Colors', 'Three colors for your gradient', `<div class="swatches">${[0, 1, 2].map((i) => `<input type="color" class="sw" style="background:${S.wpCustom[i]}" data-wpc="${i}" value="${S.wpCustom[i]}">`).join('')}</div>`)}
      ${row('Choose Photo', 'Use any image from your device', `<button class="btn lg sm" id="wp-pick">${I.image} Choose…</button>`)}
      ${row('Photo Blur', 'For photo and album-art wallpapers', sRange('wpBlur', 0, 60, 1))}
      ${row('Dim', '', sRange('wpDim', 0, 0.85, 0.01))}
      ${row('Ambient Glow', 'Soft colored light', sSwitch('orbs'))}
      ${row('Animated', 'Slowly moving light', sSwitch('animatedBg'))}
      ${row('Film Grain', '', sSwitch('grain'))}
    </div>` },
    { id: 'appearance', icon: I.palette, c: '#5e5ce6', name: 'Theme & Colors', sub: 'Dark or light, accent, text size', html: `    <div class="card group reveal">
      <h3>${I.palette} Theme & Colors</h3>
      ${row('Theme', '', `<div class="seg lg-panel" data-seg="theme">${['dark', 'light', 'auto'].map((t) => `<button data-v="${t}" class="${S.theme === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`)}
      ${row('Accent Color', 'Highlights, sliders, active buttons', `<div class="swatches">${ACCENTS.map((c) => `<button class="sw ${S.accent === c ? 'on' : ''}" style="background:${c}" data-accent="${c}"></button>`).join('')}<input type="color" class="sw" data-color="accent" value="${S.accent}"></div>`)}
      ${row('Glow Color', 'Second ambient color', `<div class="swatches">${ACCENTS.map((c) => `<button class="sw ${S.accent2 === c ? 'on' : ''}" style="background:${c}" data-accent2="${c}"></button>`).join('')}<input type="color" class="sw" data-color="accent2" value="${S.accent2}"></div>`)}
      ${row('Text Size', '', sRange('fontScale', 0.85, 1.2, 0.01))}
    </div>` },
    { id: 'glass', icon: I.sparkle, c: '#64d2ff', name: 'Glass & Motion', sub: 'Liquid glass, animations, performance', html: `    <div class="card group reveal">
      <h3>${I.sparkle} Glass & Motion</h3>
      ${row('Glass Tint', 'Color of the liquid glass buttons', `<div class="swatches">${GLASS_TINTS.map((c) => `<button class="sw ${S.glassTint === c ? 'on' : ''}" style="background:${c === 'auto' ? 'linear-gradient(135deg,rgba(255,255,255,.35),rgba(255,255,255,.05))' : c}" data-tint="${c}" title="${c === 'auto' ? 'Clear glass' : c}"></button>`).join('')}<input type="color" class="sw" data-color="glassTint" value="${S.glassTint === 'auto' ? '#888888' : S.glassTint}"></div>`)}
      ${row('Glass Frost', 'How blurry the glass is', sRange('glass', 4, 40, 1))}
      ${canRefract ? row('Liquid Refraction', 'Glass bends the light behind it (Max Effects only — heavier)', sSwitch('refract')) : ''}
      ${row('Corner Roundness', '', sRange('radius', 8, 36, 1))}
      ${row('Performance', 'Smooth keeps every animation fluid, even on older computers', `<div class="seg lg-panel" data-seg="perf">${[['smooth', 'Smooth'], ['max', 'Max Effects']].map(([v, n]) => `<button data-v="${v}" class="${S.perf === v ? 'on' : ''}">${n}</button>`).join('')}</div>`)}
      ${row('Sound Effects', 'Intro and transition sounds', sSwitch('sfx'))}
      ${row('Reduce Motion', 'Fewer animations', sSwitch('reduceMotion'))}
    </div>` },
    { id: 'sources', icon: I.link, c: '#34c759', name: 'Playlist Links', sub: 'Import Spotify & Deezer playlists', html: `    <div class="card group reveal" id="sources">
      <h3>${I.link} Playlist Links</h3>
      <p class="note">Paste a playlist, album or song link — it opens in that service's player inside Ziam.</p>
      <div class="svc-row" style="padding:0 22px" id="svc-row">${['spotify', 'apple', 'youtube', 'soundcloud', 'deezer', 'tidal'].map((k) => `<span class="svc lg" data-svc="${k}"><i style="background:${SERVICES[k].color}">${SERVICES[k].glyph}</i>${SERVICES[k].name}</span>`).join('')}</div>
      <div class="link-add"><input class="field" id="link-input" placeholder="https://open.spotify.com/playlist/…" autocomplete="off" /><button class="btn primary lg" id="link-add">${I.plus} Add</button></div>
      <div class="linked-list">${state.linked.map((l) => `<div class="linked-item" data-linked="${esc(l.id)}">${svcBadge(l.service)}<div class="meta"><b>${esc(l.title)}</b><small>${esc(SERVICES[l.service]?.name)} · ${esc(l.url)}</small></div><button class="lg icon-btn sm" data-unlink="${esc(l.id)}" title="Remove">${I.trash}</button></div>`).join('')}</div>
    </div>` },
    { id: 'profile', icon: I.user, c: '#ff6482', name: 'Profile & Intro', sub: 'Your name, the Ziam intro', html: `    <div class="card group reveal">
      <h3>${I.user} Profile & Intro</h3>
      ${row('Your Name', 'Used in your greeting', `<input class="field" style="width:200px;padding:9px 14px" data-text="name" value="${esc(S.name)}" placeholder="Name">`)}
      ${row('Intro Animation', 'Play the Ziam intro at launch', sSwitch('showIntro'))}
      ${row('Replay Intro', '', `<button class="btn lg sm" id="replay-intro">${I.play2} Replay</button>`)}
    </div>` },
    { id: 'apps', icon: I.device, c: '#0a84ff', name: 'Ziam Apps', sub: 'Mac, Windows, Android, iPhone', html: `    <div class="card group reveal">
      <h3>${I.device} Install Ziam</h3>
      ${state.installPrompt ? row('Install App', 'Add Ziam to this device', `<button class="btn primary lg sm" id="install-btn">${I.download} Install</button>`) : ''}
      ${ON_IOS && IS_STANDALONE
        ? row('Ziam for iPhone & iPad', 'Installed on your Home Screen', `<span style="color:var(--accent);font-weight:700">✓</span>`)
        : row('Ziam for iPhone & iPad', 'Safari → Share → Add to Home Screen', `<button class="btn primary lg sm" data-home="ios">${I.download} How to install</button>`)}
      ${IN_AND_APP
        ? row('Ziam for Android', 'You’re using the Android app · updates by itself', `<span style="color:var(--accent);font-weight:700">✓</span>`)
        : row('Ziam for Android', 'A real Android app — download the APK and open it', `<a class="btn primary lg sm" href="${AND_DL}">${I.download} Download for Android</a>`)}
      ${IN_MAC_APP
        ? row('Ziam for Mac', 'You’re using the Mac app · updates by itself', `<span style="color:var(--accent);font-weight:700">✓</span>`)
        : row('Ziam for Mac', 'A real Mac app — download, unzip, drag to Applications', `<a class="btn primary lg sm" href="${MAC_DL}">${I.download} Download for Mac</a>`)}
      ${IN_WIN_APP
        ? row('Ziam for Windows', 'You’re using the Windows app · updates by itself', `<span style="color:var(--accent);font-weight:700">✓</span>`)
        : row('Ziam for Windows', 'A real Windows app — download and run the installer', `<a class="btn primary lg sm" href="${WIN_DL}">${I.download} Download for Windows</a>`)}
      ${row('Linux & Chromebook', 'Chrome or Edge → Install icon in the address bar', '')}
    </div>` },
    { id: 'data', icon: I.db, c: '#8e8e93', name: 'Data & About', sub: 'Export, import, reset · version ' + VERSION, html: `    <div class="card group reveal">
      <h3>${I.db} Data & About</h3>
      ${row('Export Settings', 'Theme, sound, playlists, likes', `<button class="btn lg sm" id="export-set">${I.download} Export</button>`)}
      ${row('Import Settings', '', `<button class="btn lg sm" id="import-set">${I.import} Import</button>`)}
      ${row('Reset Appearance', '', `<button class="btn lg sm" id="reset-look">Reset</button>`)}
      ${row('Clear Library', 'Removes saved & imported songs from this device', `<button class="btn lg sm danger" id="clear-lib">${I.trash} Clear</button>`)}
      ${row('Ziam Player', 'Version ' + VERSION + ' · Open source', `<img src="icons/icon-192.png" style="width:40px;height:40px;border-radius:10px">`)}
    </div>` },
  ];
  const cat = cats.find((c) => c.id === arg);
  if (cat) return `
  <a class="set-back" href="#settings">‹ Settings</a>
  <h1 class="title">${cat.name}</h1><p class="lede">${cat.sub}</p>
  <div class="settings one">${cat.html}</div>`;
  return `
  <h1 class="title">Settings</h1><p class="lede">Make Ziam truly yours.</p>
  <div class="set-lang card reveal" data-notr>
    <div class="set-lang-t"><b>${getLang() === 'fr' ? 'Langue' : 'Language'}</b><small>${getLang() === 'fr' ? 'Choisis la langue de Ziam' : 'Choose Ziam’s language'}</small></div>
    <div class="seg lg-panel lang-big" data-seg="lang">${[['en', '🇬🇧', 'English'], ['fr', '🇫🇷', 'Français']].map(([v, f, n]) => `<button data-v="${v}" class="${getLang() === v ? 'on' : ''}"><span>${f}</span>${n}</button>`).join('')}</div>
  </div>
  <div class="set-hub">${cats.map((c) => `<a class="set-cat lg-panel reveal" href="#settings/${c.id}"><i class="ic" style="--c:${c.c}">${c.icon}</i><div class="t"><b>${c.name}</b><small>${c.sub}</small></div><span class="chev">›</span></a>`).join('')}</div>`;
}
function bindSettings() {
  const v = $('#view-settings');
  const upd = (patch, re = true) => { Object.assign(S, patch); saveSettings(); applyAppearance(); if (re) rerender(); };
  if (routeArg === 'sources') setTimeout(() => $('#sources')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  v.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.accent) upd({ accent: t.dataset.accent });
    else if (t.dataset.accent2) upd({ accent2: t.dataset.accent2 });
    else if (t.dataset.tint) upd({ glassTint: t.dataset.tint });
    else if (t.dataset.wp) { if (t.dataset.wp === 'Photo' && !state.wallpaperUrl) pickWallpaper(); else upd({ wallpaper: t.dataset.wp }); }
    else if (t.closest('[data-seg="theme"]') && t.dataset.v) upd({ theme: t.dataset.v });
    else if (t.closest('[data-seg="perf"]') && t.dataset.v) upd({ perf: t.dataset.v });
    else if (t.closest('[data-seg="lang"]') && t.dataset.v) { setLang(t.dataset.v); upd({ lang: t.dataset.v }); renderQueue(); renderLyrics(); updateNowPlaying(); toast(t.dataset.v === 'fr' ? 'Langue : Français' : 'Language: English'); }
    else if (t.closest('[data-seg="npView"]') && t.dataset.v) { upd({ npView: t.dataset.v }); updateBadge(); placeYT(); }
    else if (t.id === 'wp-pick') pickWallpaper();
    else if (t.id === 'link-add') addLink($('#link-input').value);
    else if (t.dataset.unlink) { e.stopPropagation(); await db.del('linked', t.dataset.unlink); state.linked = state.linked.filter((l) => l.id !== t.dataset.unlink); rerender(); toast('Link removed'); }
    else if (t.id === 'replay-intro') { $('#app').classList.remove('ready'); $('#dive-portal').style.display = 'none'; playIntro(); }
    else if (t.id === 'install-btn') { state.installPrompt.prompt(); state.installPrompt = null; }
    else if (t.id === 'export-set') exportSettings();
    else if (t.id === 'import-set') importSettings();
    else if (t.id === 'reset-look') { const keep = { name: S.name, showIntro: S.showIntro, onlineLyrics: S.onlineLyrics, autoplay: S.autoplay }; Object.assign(S, clone(DEFAULT_SETTINGS), keep); upd({}); toast('Appearance reset'); }
    else if (t.id === 'clear-lib') confirmSheet('Clear your library?', 'Saved and imported songs will be removed from this device. This cannot be undone.', 'Clear Library', async () => {
      await db.clear('tracks'); state.tracks = []; rerender(); toast('Library cleared');
    });
  });
  v.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.range) { S[t.dataset.range] = +t.value; paintRange(t); saveSettings(); applyAppearance(); }
    if (t.dataset.color) { S[t.dataset.color] = t.value; saveSettings(); applyAppearance(); }
    if (t.dataset.wpc) { S.wpCustom[+t.dataset.wpc] = t.value; S.wallpaper = 'Custom'; t.style.background = t.value; saveSettings(); applyAppearance(); }
    if (t.dataset.text) { S[t.dataset.text] = t.value; saveSettings(); }
    if (t.id === 'link-input') { const l = parseLink(t.value); $$('#svc-row .svc').forEach((s) => s.classList.toggle('hit', !!l && s.dataset.svc === l.service)); }
  });
  v.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.set) { upd({ [t.dataset.set]: t.checked }, false); if (t.dataset.set === 'sfx') setSfx(t.checked); }
    if (t.dataset.color || t.dataset.wpc) rerender();
  });
  $('#link-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addLink(e.target.value); });
}
function pickWallpaper() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    await db.put('kv', { id: 'wallpaper', blob: f });
    if (state.wallpaperUrl) URL.revokeObjectURL(state.wallpaperUrl);
    state.wallpaperUrl = URL.createObjectURL(f);
    S.wallpaper = 'Photo'; saveSettings(); await applyAppearance(); rerender(); toast('Wallpaper set');
  };
  inp.click();
}
function exportSettings() {
  const data = { app: 'Ziam', version: VERSION, settings: S, sound: engine.s, playlists: state.playlists, linked: state.linked, likes: [...state.likes], liked: likedTracks().filter((t) => t.kind !== 'file') };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'ziam-settings.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importSettings() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    try {
      const d = JSON.parse(await inp.files[0].text()); if (d.app !== 'Ziam') throw 0;
      if (d.settings) Object.assign(S, d.settings);
      if (d.sound) engine.apply(d.sound);
      for (const t of d.liked || []) if (!state.tracks.some((x) => x.id === t.id)) { await db.put('tracks', t); state.tracks.push(t); }
      for (const id of d.likes || []) state.likes.add(id);
      for (const p of d.playlists || []) await db.put('playlists', p);
      for (const l of d.linked || []) await db.put('linked', l);
      state.playlists = await db.all('playlists'); state.linked = await db.all('linked');
      store('ziam.likes', [...state.likes]); saveSettings(); saveSound(); applyAppearance(); rerender(); toast('Settings imported');
    } catch { toast('That file isn’t a Ziam settings file'); }
  };
  inp.click();
}

/* ============================================================
   LINKS
   ============================================================ */
async function addLink(raw) {
  const l = parseLink(raw || '');
  if (!l) { toast('Paste a valid link (https://…)'); return; }
  if (l.service === 'audio') {
    const g = guessFromName(decodeURIComponent(l.url.split('/').pop().split('?')[0]));
    const t = { id: uid(), kind: 'url', url: l.url, title: g.title, artist: g.artist || new URL(l.url).hostname, album: '', duration: await audioDuration(l.url), addedAt: Date.now() };
    await db.put('tracks', t); state.tracks.push(t); toast('Added to your library'); rerender(); return;
  }
  if (l.service === 'web') { toast('This link isn’t a supported music service'); return; }
  if ((l.service === 'spotify' || l.service === 'deezer') && /playlist|album/.test(l.kind)) { if (await importPlaylist(l)) return; }
  if (state.linked.some((x) => x.url === l.url)) { toast('Already added'); return; }
  const item = { id: uid(), ...l, title: `${SERVICES[l.service].name} ${l.kind[0].toUpperCase() + l.kind.slice(1)}`, addedAt: Date.now() };
  state.linked.push(item); await db.put('linked', item);
  toast(`${SERVICES[l.service].name} ${l.kind} added`);
  rerender();
  const info = await linkInfo(l);
  if (info) { item.title = info.title; item.thumb = info.thumb; await db.put('linked', item); rerender(); }
}
function openLinked(id) {
  const l = state.linked.find((x) => x.id === id); if (!l) return;
  if ((l.service === 'spotify' || l.service === 'deezer') && /playlist|album/.test(l.kind)) { importPlaylist(l, l.id); return; }
  const svc = SERVICES[l.service];
  if (!l.embed) { window.open(l.url, '_blank', 'noopener'); return; }
  if (!player.paused) player.pause();
  openSheet(`<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">${svcBadge(l.service)}<div style="min-width:0;flex:1"><h2 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(l.title)}</h2><p style="margin:0">${esc(svc.name)}</p></div><button class="lg icon-btn" data-close-sheet>${I.x}</button></div>
    <iframe src="${esc(l.embed)}" height="${svc.height}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <div class="actions"><button class="btn lg danger sm" data-unlink-sheet="${esc(l.id)}">${I.trash} Remove</button><a class="btn primary lg sm" href="${esc(l.url)}" target="_blank" rel="noopener">${I.ext} Open in ${esc(svc.name)}</a></div>`, { wide: true });
}

/* ============================================================
   SHEETS & MENUS
   ============================================================ */
function openSheet(html, { wide } = {}) { const sh = $('#sheet'); sh.className = 'sheet' + (wide ? ' wide' : ''); sh.innerHTML = html; $('#sheet-wrap').classList.add('open'); return sh; }
function closeSheet() { $('#sheet-wrap').classList.remove('open'); setTimeout(() => { if (!$('#sheet-wrap').classList.contains('open')) $('#sheet').innerHTML = ''; }, 400); }
function confirmSheet(title, text, ok, onOk) {
  const sh = openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn lg" data-close-sheet>Cancel</button><button class="btn lg" id="sheet-ok" style="--glass-tint:#ff453a;color:#fff">${esc(ok)}</button></div>`);
  $('#sheet-ok', sh).onclick = async () => { closeSheet(); await onOk(); };
}
function promptSheet(title, label, value, onOk) {
  const sh = openSheet(`<h2>${esc(title)}</h2><p>${esc(label)}</p><input class="field" id="sheet-in" value="${esc(value)}" /><div class="actions"><button class="btn lg" data-close-sheet>Cancel</button><button class="btn primary lg" id="sheet-ok">Save</button></div>`);
  const inp = $('#sheet-in', sh); setTimeout(() => { inp.focus(); inp.select(); }, 120);
  const ok = () => { const v = inp.value.trim(); if (!v) return; closeSheet(); onOk(v); };
  $('#sheet-ok', sh).onclick = ok; inp.onkeydown = (e) => e.key === 'Enter' && ok();
}
function openMenu(items, x, y) {
  const m = $('#menu');
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-mi="${i}" class="${it.danger ? 'danger' : ''}">${it.icon || ''}${esc(it.label)}</button>`).join('');
  m.classList.add('open');
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(10, Math.min(x, innerWidth - r.width - 10)) + 'px';
  m.style.top = Math.max(10, Math.min(y, innerHeight - r.height - 10)) + 'px';
  m.onclick = (e) => { const b = e.target.closest('[data-mi]'); if (!b) return; closeMenu(); items[+b.dataset.mi].fn(); };
}
const closeMenu = () => $('#menu').classList.remove('open');
const dot = (c, g) => `<span class="svc-dot" style="background:${c}">${g}</span>`;
function trackMenu(id, extra, x, y) {
  const t = findTrack(id); if (!t) return;
  const stored = state.tracks.some((s) => s.id === t.id);
  const links = fullSongLinks(t);
  const items = [
    { label: 'Play Next', icon: I.next, fn: () => { insertNext(t); toast('Playing next'); } },
    { label: 'Add to Queue', icon: I.queue, fn: () => { state.queue.push(t); renderQueue(); toast('Added to queue'); } },
    { label: isLiked(t) ? 'Remove from Liked' : 'Like', icon: I.heart, fn: () => toggleLike(t) },
    { label: 'Add to Playlist…', icon: I.list, fn: () => addToPlaylistSheet(t) },
  ];
  if (t.artistId) items.push({ label: 'Go to Artist', icon: I.user, fn: () => { closeNP(); location.hash = '#artist/' + t.artistId; } });
  if (t.collectionId) items.push({ label: 'Go to Album', icon: I.disc, fn: () => { closeNP(); location.hash = '#album/' + t.collectionId; } });
  if (t.kind === 'yt' || t.fullId) items.push('-', { label: 'Open in YouTube Music', icon: dot('#ff0033', '▶'), fn: () => window.open(`https://music.youtube.com/watch?v=${t.fullId || t.ytId}`, '_blank', 'noopener') });
  if (t.kind === 'preview') items.push('-',
    { label: 'Full song on Spotify', icon: dot('#1db954', 'S'), fn: () => window.open(links.spotify, '_blank', 'noopener') },
    { label: 'Full song on YouTube Music', icon: dot('#ff0033', '▶'), fn: () => window.open(links.youtube, '_blank', 'noopener') },
    { label: 'Full song on Apple Music', icon: dot('#fa2d48', '♪'), fn: () => window.open(links.apple, '_blank', 'noopener') });
  items.push('-', { label: 'Edit Info & Lyrics', icon: I.edit, fn: () => editTrackSheet(t) });
  if (extra && extra.startsWith('pl:')) items.push({ label: 'Remove from Playlist', icon: I.x, fn: async () => {
    const p = state.playlists.find((q) => q.id === extra.slice(3)); if (!p) return;
    p.trackIds = p.trackIds.filter((q) => q !== t.id); await db.put('playlists', p); rerender();
  } });
  if (stored) items.push({ label: 'Remove from Library', icon: I.trash, danger: true, fn: () => confirmSheet('Remove this song?', `“${t.title}” will be removed from your library on this device.`, 'Remove', async () => {
    await db.del('tracks', t.id); state.tracks = state.tracks.filter((q) => q.id !== t.id);
    state.likes.delete(t.id); store('ziam.likes', [...state.likes]);
    for (const p of state.playlists) if (p.trackIds.includes(t.id)) { p.trackIds = p.trackIds.filter((q) => q !== t.id); await db.put('playlists', p); }
    rerender(); toast('Removed');
  }) });
  openMenu(items, x, y);
}
async function saveToLibrary(t) {
  if (state.tracks.some((x) => x.id === t.id)) return;
  const c = { ...t, addedAt: Date.now() }; delete c._corsFailed;
  await db.put('tracks', c); state.tracks.push(c);
}
async function toggleLike(t) {
  if (!t) return;
  if (state.likes.has(t.id)) { state.likes.delete(t.id); toast('Removed from Liked Songs', 1500); }
  else { await saveToLibrary(t); state.likes.add(t.id); toast('Added to Liked Songs ♥', 1500); }
  store('ziam.likes', [...state.likes]);
  syncLikeButtons();
  if (state.route === 'liked' || state.route === 'library') rerender();
}
function syncLikeButtons() {
  const on = isLiked(state.current);
  $$('[data-act="like"]').forEach((b) => b.classList.toggle('liked', on));
  $$('[data-like]').forEach((b) => b.classList.toggle('liked', state.likes.has(b.dataset.like)));
}
function addToPlaylistSheet(t) {
  const isV = !!t.viral, lists = state.playlists.filter((p) => !!p.viral === isV);
  const sh = openSheet(`<h2>${isV ? 'Add to Viral Playlist' : 'Add to Playlist'}</h2><p>${esc(t.title)}</p><div class="stack">
    ${lists.map((p) => `<button class="linked-item" data-pick="${esc(p.id)}"><div class="src-logo" style="background:${gradientFor(p.name)}">${I.list}</div><div class="meta"><b>${esc(p.name)}</b><small>${songs(p.trackIds.length)}</small></div></button>`).join('')}
    <button class="linked-item" data-pick="__new"><div class="src-logo lg-panel" style="color:var(--accent)">${I.plus}</div><div class="meta"><b>${isV ? 'New Viral Playlist…' : 'New Playlist…'}</b></div></button></div>
    <div class="actions"><button class="btn lg" data-close-sheet>Cancel</button></div>`);
  sh.onclick = async (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const keep = async (p) => { if (p.viral || p.snap) { p.snap ||= {}; p.snap[t.id] = (({ blob, artBlob, _corsFailed, ...r }) => r)(t); } else await saveToLibrary(t); if (!p.trackIds.includes(t.id)) p.trackIds.push(t.id); await db.put('playlists', p); toast(`Added to ${p.name}`); if (state.route === 'playlist') rerender(); };
    closeSheet();
    if (b.dataset.pick === '__new') setTimeout(() => newPlaylist(keep, isV), 350);
    else await keep(state.playlists.find((p) => p.id === b.dataset.pick));
  };
}
function newPlaylist(cb, viral = false) {
  promptSheet(viral ? 'New Viral Playlist' : 'New Playlist', viral ? 'TikTok hooks — the best part of each song.' : 'Give your playlist a name.', viral ? 'My Viral Sounds' : 'My Playlist', async (name) => {
    const p = { id: uid(), name, trackIds: [], createdAt: Date.now(), ...(viral ? { viral: true, snap: {} } : {}) };
    state.playlists.push(p); await db.put('playlists', p);
    if (cb) cb(p); else location.hash = '#playlist/' + p.id;
    toast(`“${name}” created`);
  });
}
function editTrackSheet(t) {
  const sh = openSheet(`<h2>Edit Info</h2><p>Lyrics can be plain text or synced LRC ([mm:ss.xx] line).</p>
    <div class="stack"><input class="field" id="e-title" value="${esc(t.title)}" placeholder="Title"><input class="field" id="e-artist" value="${esc(t.artist || '')}" placeholder="Artist"><input class="field" id="e-album" value="${esc(t.album || '')}" placeholder="Album">
    <textarea class="field" id="e-lyrics" placeholder="[00:12.00] First line…">${esc(t.lyrics || '')}</textarea></div>
    <div class="actions"><button class="btn lg" id="e-find">${I.lyrics} Find Online</button><span style="flex:1"></span><button class="btn lg" data-close-sheet>Cancel</button><button class="btn primary lg" id="e-save">Save</button></div>`, { wide: true });
  $('#e-find', sh).onclick = async () => {
    $('#e-find', sh).innerHTML = '<span class="spinner"></span> Searching…';
    const l = await fetchLyrics({ title: $('#e-title', sh).value, artist: $('#e-artist', sh).value, album: $('#e-album', sh).value, duration: t.fullDuration || t.duration });
    $('#e-find', sh).innerHTML = `${I.lyrics} Find Online`;
    if (l) { $('#e-lyrics', sh).value = l; toast('Lyrics found'); } else toast('No lyrics found');
  };
  $('#e-save', sh).onclick = async () => {
    Object.assign(t, { title: $('#e-title', sh).value.trim() || t.title, artist: $('#e-artist', sh).value.trim(), album: $('#e-album', sh).value.trim(), lyrics: $('#e-lyrics', sh).value });
    if (state.tracks.some((x) => x.id === t.id)) await db.put('tracks', t);
    closeSheet(); rerender();
    if (state.current?.id === t.id) { updateNowPlaying(); state.lyricsFor = null; loadLyrics(t); }
    toast('Saved');
  };
}

/* ============================================================
   IMPORT
   ============================================================ */
async function importFiles(files) {
  files = [...files];
  const audio = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|webm|weba|aiff?)$/i.test(f.name));
  const lrcs = files.filter((f) => /\.lrc$/i.test(f.name));
  if (!audio.length && !lrcs.length) { toast('No audio files found'); return; }
  if (audio.length) toast(`Importing ${audio.length} song${audio.length > 1 ? 's' : ''}…`);
  let n = 0;
  for (const f of audio) {
    try {
      const tags = await readTags(f), g = guessFromName(f.name);
      const tmp = URL.createObjectURL(f); const duration = await audioDuration(tmp); URL.revokeObjectURL(tmp);
      const t = { id: uid(), kind: 'file', blob: f, title: tags.title || g.title, artist: tags.artist || g.artist || 'Unknown Artist', album: tags.album || '', artBlob: tags.picture || null, lyrics: tags.lyrics || '', duration, addedAt: Date.now() + n, fileName: f.name };
      await db.put('tracks', t); state.tracks.push(t); n++;
    } catch (e) { console.warn('Import failed', f.name, e); }
  }
  for (const l of lrcs) {
    const base = l.name.replace(/\.lrc$/i, '').toLowerCase();
    const target = state.tracks.find((t) => (t.fileName || '').replace(/\.[^.]+$/, '').toLowerCase() === base) || state.tracks.find((t) => t.title.toLowerCase() === base) || state.current;
    if (target) { target.lyrics = await l.text(); if (state.tracks.includes(target)) await db.put('tracks', target); if (state.current?.id === target.id) { state.lyricsFor = null; loadLyrics(target); } n++; }
  }
  toast(n ? `Imported ${n} file${n > 1 ? 's' : ''} ✓` : 'Nothing could be imported');
  state.libTab = 'songs'; if (state.route === 'library') rerender(); else location.hash = '#library';
}

/* ============================================================
   PLAYBACK
   ============================================================ */
const shuffled = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function setQueue(list, index, autoplay = true) {
  if (!list.length) return;
  const cur = list[index] || list[0];
  if (state.shuffle) { state.queue = [cur, ...shuffled(list.filter((t) => t !== cur))]; state.qi = 0; }
  else { state.queue = [...list]; state.qi = Math.max(0, list.indexOf(cur)); }
  playCurrent(autoplay);
}
function insertNext(t) { if (!state.queue.length) { setQueue([t], 0); return; } state.queue.splice(state.qi + 1, 0, t); renderQueue(); }
let loadToken = 0;
const wantsFull = (t) => !!t && !t.viral && (t.kind === 'yt' || t.kind === 'preview');
/** Apple results first (they have previews for the Sound Lab), then YouTube Music songs Apple doesn't have. */
const fold = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function relevance(t, q) {
  const words = fold(q).split(/\s+/).filter(Boolean); if (!words.length) return 0;
  const hay = fold(t.title + ' ' + t.artist), title = fold(t.title);
  let hit = 0; for (const w of words) if (hay.includes(w)) hit++;
  let r = hit / words.length + (words.some((w) => title.startsWith(w)) ? 0.15 : 0);
  // songs BY the artist you typed beat songs merely titled like them
  const art = fold(t.artist);
  const inArtist = words.filter((w) => w.length > 1 && art.includes(w)).length;
  if (inArtist && inArtist / words.length >= 0.5) r += 0.25;
  // tribute / karaoke / cover versions sink unless the search asks for them
  const fq = fold(q);
  for (const bad of ['karaoke', 'instrumental', 'originally', 'tribute', 'cover', 'lullab', 'for babies', 'made famous', 'in the style', 'piano version', 'remix', 'sped up', 'slowed'])
    if ((title.includes(bad) || fold(t.artist).includes(bad)) && !fq.includes(bad)) { r -= 0.7; break; }
  return r;
}
/** Apple Music + Deezer/Spotify catalog first (sorted by relevance); YouTube-only uploads are a
 *  last resort: at most 3, only relevant ones the catalogs don't have, always at the end. */
function mergeSongs(catalog, ytSongs, q = '') {
  const fq = fold(q), fake = (t) => /karaoke|originally (performed|by)|made (famous|popular)|in the style of|tribute|sunfly|backing track|lullab|for babies/.test(fold(t.title + ' ' + t.artist)) && !/karaoke|tribute|cover/.test(fq);
  let main = catalog.filter((t) => !fake(t));
  if (q) main = main.map((t, i) => ({ t, i, r: relevance(t, q) })).sort((x, y) => (y.r - x.r) || (x.i - y.i)).map((x) => x.t);
  const seen = new Set(main.map(songKey));
  const extra = (ytSongs || []).filter((t) => t.fullDuration > 60 && !seen.has(songKey(t)) && !fake(t) && (!q || relevance(t, q) >= 0.99)).slice(0, 3);
  return [...main, ...extra];
}
/** Find the full versions of the first results in the background so they start instantly. */
const warmFull = (list, n = 5) => { if (S.fullSongs) prefetchFull(list.filter(wantsFull).slice(0, n), S.ytKey); };
async function playFx(t, tok, autoplay) {
  try {
    await engine.load(audioUrl(t), { cors: true });
    if (tok !== loadToken) return;
    if (autoplay) await player.play().catch((e) => { if (e.name === 'NotAllowedError') toast('Tap play to start'); });
  } catch (e) { console.warn(e); toast('Could not play this song'); }
}
async function playFullVersion(t, tok, autoplay) {
  if (nat) return nat.load(state.queue, state.qi, { autoplay });
  // Some labels block their uploads outside YouTube (error 150): try the song's other official uploads.
  const tried = new Set();
  let ids = t.kind === 'yt' ? [t.ytId] : [];
  for (let round = 0; round < 2; round++) {
    if (round === 0 && !ids.length) { try { ids = (await findFull(t, S.ytKey)).filter((x) => !tried.has(x)); } catch { ids = []; } }
    if (round === 1) { try { ids = await findMore(t, tried); } catch { ids = []; } }
    for (const id of ids) {
      tried.add(id);
      if (tok !== loadToken) return true;
      const r = await yt.load(id, { autoplay });
      if (tok !== loadToken) return true;
      if (r === true) { t.fullId = id; return true; }
      if (r === 'slow') { $('#yt-box').classList.add('tap'); t.fullId = id; toast('Tap the video to start'); return true; }
      forgetFull(t.id, id);
    }
  }
  return false;
}
async function playCurrent(autoplay = true) {
  const t = state.queue[state.qi]; if (!t) return;
  const tok = ++loadToken;
  state.current = t; t._corsFailed = false;
  engine.pauseAll(); yt.stop(); if (nat && !wantsFull(t)) nat.stop();
  $('#yt-box').classList.remove('tap');
  state.mode = wantsFull(t) ? 'full' : 'fx';
  document.body.classList.add('loading-track');
  updateNowPlaying(); placeYT();
  if (state.mode === 'full') {
    const ok = await playFullVersion(t, tok, autoplay);
    if (tok !== loadToken) return;
    if (!ok) {
      // never fall back to a short extract: skip to the next song instead
      state.mode = 'fx'; placeYT(); updateNowPlaying(); document.body.classList.remove('loading-track'); updateBadge();
      state.failRun = (state.failRun || 0) + 1;
      const more = state.qi < state.queue.length - 1 && state.failRun <= 3;
      toast(state.failRun > 3 ? 'Full songs can’t be reached right now — check your connection' : `Full version of “${t.title}” not found${more ? ' — next song' : ''}`, 3200);
      if (more) setTimeout(() => { if (tok === loadToken) next(); }, 700);
      return;
    }
    state.failRun = 0;
  } else await playFx(t, tok, autoplay);
  if (tok !== loadToken) return;
  document.body.classList.remove('loading-track');
  applySpeedToYT();
  state.lyricsFor = null;
  addRecent(t); loadLyrics(t); renderQueue(); markPlaying(); updateBadge(); placeYT();
  if (state.route === 'sound') rerender();
  prefetchNext();
}
/** Look up the next songs' full versions in the background so they start instantly. */
function prefetchNext() {
  if (!S.fullSongs) return;
  prefetchFull(state.queue.slice(state.qi + 1, state.qi + 3).filter(wantsFull), S.ytKey);
}
const prefetchHover = debounce((id) => { const t = findTrack(id); if (wantsFull(t)) findFull(t, S.ytKey).catch(() => {}); }, 120);
document.addEventListener('pointerover', (e) => { const r = e.target.closest?.('[data-play]'); if (r) prefetchHover(r.dataset.play); }, { passive: true });
function updateBadge() {
  const t = state.current;
  $('#np-badge').textContent = !t ? '' : state.mode === 'full' ? 'Full Song' : t.viral ? 'Viral · TikTok hook' : t._corsFailed ? 'No FX' : '';
  const m = $('#np-mode');
  if (m) { m.hidden = true; m.classList.toggle('on', state.mode === 'full'); m.querySelector('span').textContent = state.mode === 'full' ? 'Full Song' : 'Preview + FX'; }
  document.body.classList.toggle('full-mode', state.mode === 'full');
  if (state.mode === 'full' && engine.ctx?.state === 'running') engine.ctx.suspend().catch(() => {});
  engine.nativeOn = state.mode === 'full'; engine.nativeTrack = t?.id || ''; engine.nativePlaying = !!t && !player.paused; engine.syncNative();
  const v = $('#np-view');
  if (v) { v.hidden = state.mode !== 'full'; v.querySelector('span').textContent = S.npView === 'cover' ? 'Album Cover' : 'Video'; v.classList.toggle('on', S.npView !== 'cover'); }
  document.body.classList.toggle('cover-view', S.npView === 'cover');
  document.body.classList.toggle('full-song', state.mode === 'full');
}
function toggleNpView() {
  S.npView = S.npView === 'cover' ? 'video' : 'cover'; saveSettings(); updateBadge(); placeYT();
  toast(S.npView === 'cover' ? 'Album cover only' : 'Video', 1600);
}
function applySpeedToYT() { yt.setRate(engine.s.enabled ? engine.s.speed : 1); yt.volume = engine.s.volume; }
/** Switch the current song between the full version and the preview with effects. */
async function toggleSongMode() {
  const t = state.current; if (!t || t.kind !== 'preview') return;
  t._preview = state.mode === 'full';
  if (!t._preview && !S.fullSongs) { S.fullSongs = true; saveSettings(); }
  await playCurrent(true);
  toast(state.mode === 'full' ? 'Full song' : 'Preview with Sound Lab effects', 1600);
}

/* ---------- YouTube video placement (the official player must stay visible) ---------- */
let placeRaf = 0;
function placeYT() {
  cancelAnimationFrame(placeRaf);
  placeRaf = requestAnimationFrame(() => {
    const box = $('#yt-box'), np = $('#np');
    const on = state.mode === 'full' && !!state.current && !nat;
    box.classList.toggle('on', on);
    if (!on) return;
    const wrap = $('#np-art-wrap');
    const npOpen = np.classList.contains('open');
    let r = null;
    if (npOpen && wrap.offsetParent && S.npView !== 'cover') {
      const a = wrap.getBoundingClientRect(), n = np.getBoundingClientRect();
      if (a.width >= 150) r = { left: a.left - n.left, top: a.top - n.top, w: a.width, h: a.height, rad: np.classList.contains('immersive') ? 28 : 24 };
    }
    box.classList.toggle('in-np', !!r);
    if (!r) {
      const w = 200, mini = $('#mini').getBoundingClientRect();
      r = npOpen ? { left: innerWidth - w - 18, top: innerHeight - w - (np.classList.contains('immersive') ? 120 : 18), w, h: w, rad: 22 }
        : { left: innerWidth - w - 16, top: Math.max(80, mini.top - w - 12), w, h: w, rad: 22 };
    }
    const sz = Math.max(200, Math.round(r.w)), szh = Math.max(200, Math.round(r.h));
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: sz + 'px', height: szh + 'px', borderRadius: r.rad + 'px' });
    box.style.setProperty('--w', sz + 'px'); box.style.setProperty('--h', szh + 'px');
  });
}
window.addEventListener('resize', placeYT);
function addRecent(t) {
  const snap = t.kind === 'file' ? { id: t.id, ref: true } : (({ blob, artBlob, _corsFailed, ...r }) => r)(t);
  state.recent = [snap, ...state.recent.filter((x) => x.id !== t.id)].slice(0, 24);
  store('ziam.recent', state.recent.filter((x) => !x.ref));
  state.recent = state.recent.map((x) => (x.ref ? state.tracks.find((q) => q.id === x.id) || x : x)).filter((x) => !x.ref);
}
engine.addEventListener('error', async () => {
  const t = state.current;
  if (!t || state.mode === 'full' || engine.active !== engine.el) return;
  if ((t.kind === 'preview' || t.kind === 'url') && !t._corsFailed) {
    t._corsFailed = true;
    await engine.load(t.url, { cors: false }); player.play().catch(() => {});
    updateBadge(); return;
  }
  toast('This song can’t be played');
});
function next(auto = false) {
  if (!state.queue.length) return;
  if (auto && state.repeat === 'one') { player.currentTime = 0; player.play(); return; }
  if (state.qi < state.queue.length - 1) state.qi++;
  else if (state.repeat === 'all' || !auto) state.qi = 0;
  else { player.pause(); return; }
  playCurrent(true);
}
function prev() {
  if (player.currentTime > 3 || !state.queue.length) { player.currentTime = 0; return; }
  state.qi = state.qi > 0 ? state.qi - 1 : (state.repeat === 'all' ? state.queue.length - 1 : 0);
  playCurrent(true);
}
async function playCharts() {
  try { if (!state.charts) { toast('Loading the charts…'); state.charts = await topCharts(25); } setQueue(state.charts, 0); openNP(); }
  catch { toast('Connect to the internet to load the charts'); }
}
async function toggle() {
  if (!state.current) { if (state.tracks.length) setQueue([...state.tracks], 0); else playCharts(); return; }
  if (player.paused) await player.play().catch(() => {}); else player.pause();
}
function toggleShuffle() {
  state.shuffle = !state.shuffle;
  if (state.shuffle && state.queue.length > 1) { const cur = state.queue[state.qi]; state.queue = [cur, ...shuffled(state.queue.filter((_, i) => i !== state.qi))]; state.qi = 0; }
  syncModeButtons(); popBtn('shuffle'); renderQueue(); toast(state.shuffle ? 'Shuffle on' : 'Shuffle off', 1300);
}
function cycleRepeat() { state.repeat = { off: 'all', all: 'one', one: 'off' }[state.repeat]; syncModeButtons(); popBtn('repeat'); toast({ off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[state.repeat], 1300); }
/** A little bounce on the shuffle / repeat button, so you see it change. */
function popBtn(act) {
  $$(`[data-act="${act}"]`).forEach((b) => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); b.addEventListener('animationend', () => b.classList.remove('pop'), { once: true }); });
}
function syncModeButtons() {
  $$('[data-act="shuffle"]').forEach((b) => b.classList.toggle('on', state.shuffle));
  $$('[data-act="repeat"]').forEach((b) => { b.classList.toggle('on', state.repeat !== 'off'); b.classList.toggle('rep-one', state.repeat === 'one'); });
}
player.addEventListener('play', () => { document.body.classList.add('is-playing'); markPlaying(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
player.addEventListener('pause', () => { document.body.classList.remove('is-playing'); markPlaying(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
player.addEventListener('ended', () => { if (S.autoplay || state.repeat === 'one') next(true); });
player.addEventListener('loadedmetadata', () => tick(true));
player.addEventListener('play', () => { document.body.classList.remove('loading-track'); $('#yt-box').classList.remove('tap'); });
function markPlaying() {
  const id = state.current?.id;
  $$('.trk[data-play]').forEach((r) => {
    const on = r.dataset.play === id; r.classList.toggle('playing', on);
    const n = r.querySelector('.n'); if (n) n.innerHTML = on && !player.paused ? '<span class="eq-anim"><i></i><i></i><i></i></span>' : n.dataset.n;
  });
}

/* ---------- Now Playing UI ---------- */
const blurMemo = new Map();
/** Pre-blur the cover into a small picture once (much cheaper than a live CSS blur on every frame). */
function blurredArt(url) {
  if (blurMemo.has(url)) return blurMemo.get(url);
  const p = new Promise((res) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 10; // tinier = softer when scaled up
        const x = c.getContext('2d'); x.filter = 'blur(2px) saturate(1.8)';
        x.drawImage(img, -3, -3, 16, 16);
        res(c.toDataURL('image/jpeg', 0.85));
      } catch { res(url); }
    };
    img.onerror = () => res(url);
    img.src = url;
  });
  blurMemo.set(url, p); if (blurMemo.size > 30) blurMemo.delete(blurMemo.keys().next().value);
  return p;
}
async function updateNowPlaying() {
  const t = state.current, u = artUrl(t);
  $('#mini-title').textContent = t ? t.title : tr('Not Playing');
  $('#mini-artist').textContent = t ? (t.artist || 'Unknown Artist') : tr('Search for any song to begin');
  $('#mini-art').innerHTML = t ? artHTML(t, 120) : '';
  $('#np-title').textContent = t?.title || tr('Not Playing');
  $('#np-artist').textContent = t?.artist || '—';
  $('#fb-title').textContent = t?.title || ''; $('#fb-artist').textContent = t?.artist || '';
  $('#fb-art').innerHTML = t ? artHTML(t, 120) : '';
  const art = $('#np-art');
  art.innerHTML = t ? artHTML(t, ['extra', 'lossless'].includes(S.quality) ? 1000 : 600) : '';
  art.animate([{ opacity: 0.2, transform: 'scale(.92)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 700, easing: APPLE });
  $('#np-badge').textContent = t?.kind === 'preview' ? '30s Preview' : '';
  $$('.np-blob').forEach((b) => { b.style.background = t ? gradientFor(t.album || t.title) : '#111'; });
  if (u) blurredArt(sized(u, 100) || u).then((b) => { if (state.current === t) $$('.np-blob').forEach((el) => { el.style.background = `center/cover url('${b}')`; }); });
  document.title = t ? `${t.title} · Ziam` : 'Ziam Player';
  syncLikeButtons();
  if (S.wallpaper === 'Album Art') applyAppearance();
  if (u) { const c = await averageColor(u); if (c) { art.style.boxShadow = `0 40px 110px rgba(${c.join(',')},.55), 0 0 0 .5px rgba(255,255,255,.15)`; $('#np').style.setProperty('--neon', neonOf(c)); } }
  else $('#np').style.removeProperty('--neon');
  if ('mediaSession' in navigator && t) {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || 'Ziam', artwork: [{ src: u || 'icons/icon-512.png', sizes: '512x512' }] }); } catch {}
  }
}
/** A vivid neon version of the album's colour. */
function neonOf([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0;
  if (mx !== mn) { const d = mx - mn; h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return mx - mn < 0.06 ? S.accent : `hsl(${Math.round(h)} 100% 62%)`;
}
let lastLyric = -1, userScrolledAt = 0, lastSec = -1, lastP = -1;
const els = {};
function tick(force) {
  const cur = player.currentTime || 0;
  let dur = player.duration;
  if (!isFinite(dur) || !dur) dur = (state.mode === 'full' ? state.current?.fullDuration : state.current?.duration) || 0;
  const p = dur ? Math.min(1, cur / dur) : 0;
  els.mf ||= $('#mini-fill'); els.ff ||= $('#fb-fill'); els.seek ||= $('#np-seek'); els.cur ||= $('#np-cur'); els.dur ||= $('#np-dur');
  if (force || Math.abs(p - lastP) > 0.0008) {
    lastP = p;
    els.mf.style.transform = els.ff.style.transform = `scaleX(${p})`;
    if (!els.seek.dragging && $('#np').classList.contains('open')) { els.seek.value = p * 1000; paintRange(els.seek); }
  }
  const sec = Math.floor(cur);
  if (force || sec !== lastSec) {
    lastSec = sec;
    els.cur.textContent = fmtTime(cur);
    els.dur.textContent = '-' + fmtTime(Math.max(0, dur - cur));
  }
  if (state.lyrics?.synced) syncLyrics(cur, force);
  if (force && 'mediaSession' in navigator && navigator.mediaSession.setPositionState && isFinite(dur) && dur) {
    try { navigator.mediaSession.setPositionState({ duration: dur, position: Math.min(cur, dur), playbackRate: 1 }); } catch {}
  }
}

/* ---------- Lyrics ---------- */
async function loadLyrics(t) {
  if (!t || state.lyricsFor === t.id) return;
  state.lyricsFor = t.id; state.lyrics = null; lastLyric = -1;
  renderLyrics('loading');
  let text = t.lyrics;
  if (!text && S.onlineLyrics && navigator.onLine) {
    text = await fetchLyrics({ title: t.title, artist: t.artist, album: t.album, duration: t.fullDuration || t.duration });
    if (state.current?.id !== t.id) return;
    if (text) { t.lyrics = text; if (state.tracks.some((x) => x.id === t.id)) db.put('tracks', t).catch(() => {}); }
  }
  // 30-second previews start mid-song, so their timing can't match: show the full lyrics as text
  const timed = t.kind !== 'preview' || state.mode === 'full';
  if (text) state.lyrics = isSynced(text) && timed ? { synced: true, lines: parseLRC(text) }
    : { synced: false, lines: (isSynced(text) ? parseLRC(text).map((l) => l.text) : text.split(/\r?\n/)).map((x) => ({ text: x })) };
  renderLyrics();
}
function renderLyrics(mode) {
  const box = $('#lyrics');
  box.classList.toggle('plain', !!state.lyrics && !state.lyrics.synced);
  $('#np').classList.toggle('no-lyrics', !state.lyrics);
  if (mode === 'loading') { box.innerHTML = '<div class="lyr-empty"><span class="spinner"></span></div>'; return; }
  if (!state.current) { box.innerHTML = '<div class="lyr-empty">Play a song to see its lyrics.</div>'; return; }
  if (!state.lyrics) { box.innerHTML = `<div class="lyr-empty">No lyrics for this song yet.<br><button class="btn lg" id="lyr-add">${I.edit} Add Lyrics</button></div>`; $('#lyr-add').onclick = () => editTrackSheet(state.current); return; }
  const note = state.current.kind === 'preview' && state.mode !== 'full' ? '<p class="lyr-note">FULL LYRICS · 30-SECOND PREVIEW</p>' : '';
  const L = state.lyrics.lines;
  if (state.lyrics.synced) timeWords(L);
  const lines = L.map((l, i) => `<p class="ln" data-i="${i}">${l.words ? l.words.map((w) => `<span class="w" style="--d:${Math.max(0.12, Math.min(0.7, w.e - w.s)).toFixed(2)}s">${esc(w.w)}</span>`).join(' ') : esc(l.text)}${l.text ? '' : '<span class="w">♪</span>'}</p>`).join('');
  box.innerHTML = `<div class="lyr-track">${note}${lines}</div>`;
  box.scrollTop = 0; lyrY = 0; curWords = null;
  if (state.lyrics.synced) syncLyrics(player.currentTime, true);
}
/** Spread each line's time over its words (weighted by length) for the word-by-word glow. */
function timeWords(L) {
  L.forEach((l, i) => {
    const ws = (l.text || '').split(/\s+/).filter(Boolean);
    const gap = (L[i + 1]?.time ?? l.time + 6) - l.time;
    const len = Math.max(0.6, Math.min(gap * 0.9, 0.42 * ws.length + 0.05 * l.text.length + 0.4));
    const tot = ws.reduce((a, w) => a + w.length + 2, 0) || 1;
    let acc = 0;
    l.words = ws.length ? ws.map((w) => { const st = l.time + len * acc / tot; acc += w.length + 2; return { w, s: st, e: l.time + len * acc / tot }; }) : null;
  });
}
let curWords = null, wIdx = -1, lyrY = 0;
/** Move the lyrics by translating the track (GPU) — no scrolling, no per-frame JavaScript. */
function lyrSet(y, animate) {
  const box = $('#lyrics'), tr = box?.firstElementChild; if (!tr || box.classList.contains('plain')) return;
  lyrY = Math.max(0, Math.min(Math.max(0, tr.offsetHeight - box.clientHeight), y));
  tr.style.transition = animate ? '' : 'none';
  tr.style.transform = `translate3d(0, ${-lyrY}px, 0)`;
}
function lyrScroll(box, top, instant) { lyrSet(top, !(instant || S.reduceMotion)); }
// YouTube reports time in coarse steps: glide between reports so words light up smoothly
let stRaw = -1, stAt = 0, stLast = 0;
function smoothTime() {
  const raw = player.currentTime || 0, now = performance.now();
  let t;
  if (player.paused || state.mode !== 'full') { stRaw = raw; stAt = now; t = raw; }
  else {
    if (raw !== stRaw) { stRaw = raw; stAt = now; }
    t = raw + Math.min(0.6, (now - stAt) / 1000) * (engine.s.enabled ? engine.s.speed : 1);
  }
  if (!player.paused && t < stLast && stLast - t < 1.2) t = stLast; // tiny step back → hold
  stLast = t;
  return t;
}
function syncLyrics(cur, force) {
  cur = smoothTime();
  const lines = state.lyrics.lines; let idx = -1;
  for (let i = 0; i < lines.length; i++) { if (lines[i].time <= cur + 0.15) idx = i; else break; }
  const box = $('#lyrics');
  if (idx !== lastLyric || force) {
    lastLyric = idx;
    const els = $$('.ln', box);
    els.forEach((el, i) => { el.classList.toggle('on', i === idx); el.classList.toggle('past', i < idx); el.classList.toggle('next', i === idx + 1); });
    const el = els[idx];
    curWords = el ? { line: lines[idx], spans: $$('.w', el) } : null; wIdx = -1;
    if (el && Date.now() - userScrolledAt > 3500 && box.offsetParent) lyrScroll(box, el.offsetTop - box.clientHeight * 0.36, force);
  } else if (userScrolledAt && Date.now() - userScrolledAt > 3500) {
    // you scrolled away: glide back to the line being sung
    userScrolledAt = 0;
    const el = box.querySelector(`.ln[data-i="${idx}"]`);
    if (el && box.offsetParent) lyrScroll(box, el.offsetTop - box.clientHeight * 0.36);
  }
  // neon, word by word: each word fades in over its own length (no per-frame work)
  const cw = curWords;
  if (!cw || !cw.line.words) return;
  const W = cw.line.words;
  let j = -1; for (let k = 0; k < W.length; k++) if (W[k].s <= cur) j = k;
  if (j !== wIdx) {
    cw.spans.forEach((sp, k) => { if ((k <= j) !== sp.classList.contains('lit')) sp.classList.toggle('lit', k <= j); });
    wIdx = j;
  }
}

/* ---------- Queue ---------- */
function renderQueue() {
  const box = $('#queue');
  if (!state.queue.length) { box.innerHTML = '<div class="lyr-empty" style="text-align:center;padding:40px;color:rgba(255,255,255,.7)">Your queue is empty.</div>'; return; }
  const cur = state.queue[state.qi], up = state.queue.slice(state.qi + 1);
  const r = (t, i, isCur) => `<div class="trk ${isCur ? 'cur' : ''}" data-qi="${i}"><div class="a">${artHTML(t, 120)}</div><div style="min-width:0"><div class="tt">${esc(t.title)}</div><div class="ta">${esc(t.artist || '')}</div></div>
    ${isCur ? '' : `<div class="qbtns"><button class="lg icon-btn sm" data-qup="${i}">${I.up}</button><button class="lg icon-btn sm" data-qrm="${i}">${I.x}</button></div>`}</div>`;
  box.innerHTML = `<h4>Now Playing</h4>${r(cur, state.qi, true)}<h4>Up Next ${up.length ? '<button class="chip lg" id="q-clear">Clear</button>' : ''}</h4>
    ${up.length ? up.slice(0, 100).map((t, k) => r(t, state.qi + 1 + k)).join('') : '<p style="color:rgba(255,255,255,.5);padding:0 8px">Nothing queued.</p>'}`;
}
$('#queue').addEventListener('click', (e) => {
  const up = e.target.closest('[data-qup]'), rm = e.target.closest('[data-qrm]'), rw = e.target.closest('[data-qi]');
  if (e.target.closest('#q-clear')) { state.queue = state.queue.slice(0, state.qi + 1); renderQueue(); return; }
  if (up) { const i = +up.dataset.qup; if (i > state.qi + 1) { [state.queue[i - 1], state.queue[i]] = [state.queue[i], state.queue[i - 1]]; renderQueue(); } return; }
  if (rm) { state.queue.splice(+rm.dataset.qrm, 1); renderQueue(); return; }
  if (rw && +rw.dataset.qi !== state.qi) { state.qi = +rw.dataset.qi; playCurrent(true); }
});

/* ---------- Now Playing sheet & immersive full screen ---------- */
function openNP(pane) { closeSearch(); $('#np').classList.add('open'); document.body.classList.add('np-open'); $('#np').setAttribute('aria-hidden', 'false'); if (pane) setPane(pane); renderQueue(); tick(true); placeYT(); }
function closeNP() { exitImmersive(); $('#np').classList.remove('open'); document.body.classList.remove('np-open'); $('#np').setAttribute('aria-hidden', 'true'); placeYT(); }
function setPane(p) {
  state.npPane = p;
  $$('#np-seg button').forEach((b) => b.classList.toggle('on', b.dataset.pane === p));
  $('#np-body').classList.toggle('with-pane', p !== 'none');
  $('#pane-lyrics').classList.toggle('on', p === 'lyrics');
  $('#pane-queue').classList.toggle('on', p === 'queue');
  if (p === 'lyrics' && state.lyrics?.synced) setTimeout(() => syncLyrics(player.currentTime, true), 60);
  placeYT(); setTimeout(placeYT, 700);
}
let idleTimer;
function poke() { const np = $('#np'); np.classList.remove('idle'); clearTimeout(idleTimer); if (np.classList.contains('immersive')) idleTimer = setTimeout(() => np.classList.add('idle'), COARSE ? 3500 : 3000); }
// Phones: any touch in full screen brings the controls back (the buttons never stay hidden).
document.addEventListener('pointerdown', () => { if (document.querySelector('#np.immersive')) poke(); }, { capture: true, passive: true });
function enterImmersive() {
  const np = $('#np');
  if (!np.classList.contains('open')) openNP();
  np.classList.add('immersive'); np.classList.toggle('no-lyrics', !state.lyrics);
  setPane('lyrics');
  document.documentElement.requestFullscreen?.().catch(() => {});
  poke(); lastLyric = -1; setTimeout(() => state.lyrics?.synced && syncLyrics(player.currentTime, true), 120);
  setTimeout(placeYT, 60); setTimeout(placeYT, 700);
}
function exitImmersive() {
  const np = $('#np'); np.classList.remove('immersive', 'idle'); clearTimeout(idleTimer);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setTimeout(placeYT, 60); setTimeout(placeYT, 700);
}
const syncQuickChips = () => $$('.np-quick [data-fx]').forEach((c) => { const k = c.dataset.fx, s = engine.s; c.classList.toggle('on', k === 'bass' ? s.bass >= 4 : k === 'boost' ? s.boost > 1 : k === 'karaoke' ? s.karaoke > 0 : !!s[k]); });

/* ---------- Visualizer loop ---------- */
let frame = 0;
let lastFrame = 0;
function loop(now = 0) {
  if (document.hidden) { setTimeout(() => requestAnimationFrame(loop), 1000); return; }
  if (COARSE) {
    // Phones: no 30-frames-a-second loop unless lyrics are scrolling or a live meter is on screen.
    const np = $('#np'), open = np.classList.contains('open');
    const live = (open && state.npPane === 'lyrics' && state.lyrics?.synced && !player.paused)
      || ((state.route === 'sound' || $('#spk-hud.on')) && state.mode !== 'full' && !player.paused);
    if (!live) { if (!player.paused) tick(false); setTimeout(() => requestAnimationFrame(loop), 500); return; }
    requestAnimationFrame(loop);
    if (now - lastFrame < 48) return;
  } else requestAnimationFrame(loop);
  lastFrame = now;
  frame++;
  if (!player.paused) tick(false);
  const npOpen = $('#np').classList.contains('open') && !$('#np').classList.contains('immersive');
  const meterEl = state.route === 'sound' ? $('#meter') : null;
  if (state.route === 'sound' || $('#spk-hud.on')) spk.frame(engine.s, state.mode === 'full' ? null : engine.levels(), state.mode !== 'full', performance.now());
  if (!npOpen && !meterEl) return;
  if (S.perf === 'smooth' && frame % 2) return;
  const spec = state.mode === 'full' ? null : engine.spectrum();
  if (npOpen && !(COARSE && !spec)) {
    const c = $('#np-viz'), dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (w) {
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
      const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
      const bars = 48, bw = w / bars, tm = performance.now() / 1000;
      for (let i = 0; i < bars; i++) {
        const k = Math.abs(i - bars / 2) / (bars / 2);
        let v = spec ? spec[Math.floor((1 - k) * 60) + 2] / 255 : (player.paused ? 0.04 : 0.15 + 0.12 * Math.sin(tm * 3 + i * 0.5));
        if (player.paused && spec) v *= 0.3;
        const bh = Math.max(2, v * h);
        x.fillStyle = `rgba(255,255,255,${0.25 + v * 0.6})`;
        x.beginPath(); x.roundRect ? x.roundRect(i * bw + 1, (h - bh) / 2, bw - 2, bh, 2) : x.rect(i * bw + 1, (h - bh) / 2, bw - 2, bh); x.fill();
      }
    }
  }
  const meter = meterEl;
  if (meter) for (let i = 0; i < meter.children.length; i++) meter.children[i].style.height = Math.max(6, (spec ? spec[Math.floor(i * 4.5) + 1] / 255 : 0.05) * 100) + '%';
}

/* ============================================================
   LIQUID GLASS INTERACTION / TILT
   ============================================================ */
let pmEvt = null;
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  if (!pmEvt) requestAnimationFrame(() => {
    const ev = pmEvt; pmEvt = null;
    const g = ev.target.closest?.('.lg, .lg-panel');
    if (g) { const r = g.getBoundingClientRect(); g.style.setProperty('--lx', ev.clientX - r.left + 'px'); g.style.setProperty('--ly', ev.clientY - r.top + 'px'); }
    const c = ev.target.closest?.('.card');
    if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', ev.clientX - r.left + 'px'); c.style.setProperty('--my', ev.clientY - r.top + 'px'); }
    if (document.querySelector('#np.immersive')) poke();
  });
  pmEvt = e;
}, { passive: true });
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest?.('.lg');
  if (g && !S.reduceMotion) { g.classList.remove('squish'); void g.offsetWidth; g.classList.add('squish'); g.addEventListener('animationend', () => g.classList.remove('squish'), { once: true }); }
}, { passive: true });
function bindTilt(el, max = 14) {
  if (el._tilt || matchMedia('(pointer: coarse)').matches) return; el._tilt = true;
  el.addEventListener('pointermove', (e) => {
    if (S.reduceMotion) return;
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateY(${(px - 0.5) * max}deg) rotateX(${(0.5 - py) * max}deg) scale(1.03)`;
    el.style.setProperty('--gx', px * 100 + '%'); el.style.setProperty('--gy', py * 100 + '%');
  });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; });
}

/* ============================================================
   GLOBAL EVENTS
   ============================================================ */
document.addEventListener('click', (e) => {
  if (!e.target.closest('#menu')) closeMenu();
  const t = e.target;
  const act = t.closest('[data-act]');
  if (act) {
    const a = act.dataset.act;
    ({ toggle, next: () => next(), prev, shuffle: toggleShuffle, repeat: cycleRepeat, lyrics: () => openNP('lyrics'), queue: () => openNP('queue'), like: () => { toggleLike(state.current); } })[a]?.();
    return;
  }
  const lk = t.closest('[data-like]');
  if (lk) { e.stopPropagation(); toggleLike(findTrack(lk.dataset.like)); return; }
  const mb = t.closest('[data-menu]');
  if (mb) { e.stopPropagation(); const r = mb.getBoundingClientRect(); trackMenu(mb.dataset.menu, mb.dataset.extra, r.left - 200, r.bottom + 6); return; }
  const play = t.closest('[data-play]');
  if (play) { const list = listOf(play.dataset.list); const tr = findTrack(play.dataset.play); const L = list.length ? list : (tr ? [tr] : []); setQueue(L, Math.max(0, L.findIndex((x) => x.id === play.dataset.play))); return; }
  const pl = t.closest('[data-play-list]'); if (pl) { state.shuffle = false; syncModeButtons(); setQueue(listOf(pl.dataset.playList), 0); return; }
  const sl = t.closest('[data-shuffle-list]'); if (sl) { state.shuffle = true; syncModeButtons(); const l = listOf(sl.dataset.shuffleList); setQueue(l, Math.floor(Math.random() * l.length)); return; }
  const fx = t.closest('[data-fx-preset]'); if (fx) { applyFxPreset(fx.dataset.fxPreset); return; }
  const ln = t.closest('[data-linked]'); if (ln && !t.closest('[data-unlink]')) { e.preventDefault(); openLinked(ln.dataset.linked); return; }
  const g = t.closest('[data-genre]'); if (g) { state.searchTab = 'top'; location.hash = '#search/' + encodeURIComponent(g.dataset.genre); return; }
  const stab = t.closest('[data-stab]'); if (stab) { state.searchTab = stab.dataset.stab; $$('#search-seg button').forEach((x) => x.classList.toggle('on', x.dataset.tab === state.searchTab)); drawSearch(); return; }
  const al = t.closest('[data-add-link]'); if (al) { addLink(al.dataset.addLink); return; }
  const h = t.closest('[data-home]');
  if (h) {
    e.preventDefault();
    const a = h.dataset.home;
    if (a === 'import') $('#file-input').click();
    if (a === 'recs') { const l = listOf('recs'); if (l.length) setQueue(l, 0); }
    if (a === 'ios') showIosInstall();
    if (a === 'newpl') newPlaylist();
    if (a === 'charts') playCharts();
    if (a === 'search') { $('#main').scrollTo({ top: 0, behavior: 'smooth' }); gs.input.focus(); }
    return;
  }
  const q = t.closest('.np-quick [data-fx]');
  if (q) {
    const k = q.dataset.fx, s = engine.s;
    if (k === 'karaoke') { setKaraoke(!(s.karaoke > 0)); return; }
    const turningOn = k === 'bass' ? s.bass < 4 : k === 'boost' ? !(s.boost > 1) : !s[k];
    engine.apply(k === 'bass' ? { bass: s.bass >= 4 ? 0 : 12, enabled: true } : k === 'boost' ? { boost: s.boost > 1 ? 1 : 2, enabled: true } : { [k]: !s[k], enabled: true });
    saveSound(); syncQuickChips();
    if (turningOn) needFx({ bass: 'Bass Boost', boost: 'Volume Boost', clear: 'Clear Sound', normalize: 'Normalize' }[k] || 'This effect');
    return;
  }
  if (t.closest('[data-close-sheet]')) { closeSheet(); return; }
  const us = t.closest('[data-unlink-sheet]');
  if (us) { const id = us.dataset.unlinkSheet; closeSheet(); db.del('linked', id); state.linked = state.linked.filter((l) => l.id !== id); rerender(); toast('Removed'); return; }
  if (t.closest('[data-new-viral]')) { newPlaylist(null, true); return; }
  const lseg = t.closest('#lib-seg button');
  if (lseg) {
    // only the list changes: no full-page redraw (smooth, no jump)
    state.libTab = lseg.dataset.tab;
    $$('#lib-seg button').forEach((b) => b.classList.toggle('on', b === lseg));
    const body = $('#lib-body');
    if (!body) { rerender(); return; }
    body.innerHTML = libBody(state.libTab);
    body.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: APPLE });
    markPlaying();
    return;
  }
  const ren = t.closest('[data-pl-rename]');
  if (ren) { const p = state.playlists.find((x) => x.id === ren.dataset.plRename); promptSheet('Rename Playlist', '', p.name, async (n) => { p.name = n; await db.put('playlists', p); rerender(); }); return; }
  const del = t.closest('[data-pl-delete]');
  if (del) { const p = state.playlists.find((x) => x.id === del.dataset.plDelete); confirmSheet('Delete playlist?', `“${p.name}” will be deleted. Songs stay in your library.`, 'Delete', async () => { await db.del('playlists', p.id); state.playlists = state.playlists.filter((x) => x !== p); location.hash = '#library'; }); }
});
$('#sheet-wrap').addEventListener('click', (e) => { if (e.target.id === 'sheet-wrap') closeSheet(); });
$('#mini-open').addEventListener('click', () => openNP());
$('#np-close').addEventListener('click', closeNP);
$('#np-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { if ($('#np.immersive')) exitImmersive(); setPane(b.dataset.pane); } });
/* Bottom row: audio output (AirPods, car, speaker... via the system picker), lyrics, up next */
const routeEl = (() => { const a = new Audio(); a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'allow'); return a; })();
const canPickRoute = typeof routeEl.webkitShowPlaybackTargetPicker === 'function' || typeof navigator.mediaDevices?.selectAudioOutput === 'function';
$('#np-route').hidden = !canPickRoute;
$('#np-route').addEventListener('click', async () => {
  try {
    if (typeof routeEl.webkitShowPlaybackTargetPicker === 'function') routeEl.webkitShowPlaybackTargetPicker();
    else { const d = await navigator.mediaDevices.selectAudioOutput(); if (d?.label) $('#np-route span').textContent = d.label; }
  } catch {}
});
$$('#np-foot [data-pane]').forEach((b) => b.addEventListener('click', () => setPane(state.npPane === b.dataset.pane ? 'none' : b.dataset.pane)));
/* iPhone app: follow what the iPhone plays, even when you skip from the lock screen */
if (nat) {
  nat.addEventListener('track', (e) => {
    const qi = nat._base + e.offset, t = state.queue[qi];
    if (!t || qi === state.qi) return;
    state.qi = qi; state.current = t; ++loadToken;
    state.lyricsFor = null; updateNowPlaying(); addRecent(t); loadLyrics(t); renderQueue(); markPlaying(); updateBadge();
  });
  const ROUTE_ICONS = {
    airpods: '<path d="M7 4a3 3 0 0 0-3 3v1a3 3 0 0 0 2 2.8V19a1.5 1.5 0 0 0 3 0V7a3 3 0 0 0-2-3zM17 4a3 3 0 0 1 3 3v1a3 3 0 0 1-2 2.8V19a1.5 1.5 0 0 1-3 0V7a3 3 0 0 1 2-3z"/>',
    car: '<path d="M5 16V11l2-5h10l2 5v5M3 16h18v3H3zM7 19v2M17 19v2"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/>',
    speaker: '<rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="14" r="3.5"/><circle cx="12" cy="6.5" r="1"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.5" y="14" width="5" height="7" rx="2"/><rect x="16.5" y="14" width="5" height="7" rx="2"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10.5 18.5h3"/>',
    tv: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8"/>',
  };
  nat.addEventListener('route', (e) => {
    const b = $('#np-route'); b.hidden = false;
    b.querySelector('svg').innerHTML = ROUTE_ICONS[e.kind] || ROUTE_ICONS.speaker;
    b.querySelector('span').textContent = e.name || 'iPhone';
  });
  nat.addEventListener('needsSubscription', () => toast('Apple Music is needed to play full songs', 3600));
  $('#np-route').hidden = false;
  $('#np-route').addEventListener('click', (e) => { e.stopImmediatePropagation(); nativeCmd({ cmd: 'routePicker' }); }, true);
  nativeCmd({ cmd: 'hello' });
}
$('#np-full').addEventListener('click', () => ($('#np.immersive') ? exitImmersive() : enterImmersive()));
$('#np-full-exit').addEventListener('click', exitImmersive);
$('#np-open-lab').addEventListener('click', closeNP);
$('#np-artist').addEventListener('click', () => { const t = state.current; if (!t) return; closeNP(); location.hash = t.artistId ? '#artist/' + t.artistId : '#search/' + encodeURIComponent((t.artist || '').split(/,|&| feat/i)[0].trim()); });
$('#np-more').addEventListener('click', (e) => { if (state.current) { const r = e.currentTarget.getBoundingClientRect(); trackMenu(state.current.id, '', r.left - 190, r.bottom + 6); } });
$('#lyrics').addEventListener('click', (e) => { const ln = e.target.closest('.ln'); if (!ln || !state.lyrics?.synced) return; player.currentTime = state.lyrics.lines[+ln.dataset.i].time; userScrolledAt = 0; if (player.paused) player.play(); });
$('#lyrics').addEventListener('wheel', (e) => { if ($('#lyrics').classList.contains('plain')) return; userScrolledAt = Date.now(); lyrSet(lyrY + e.deltaY, false); }, { passive: true });
let lyrTouch = null;
$('#lyrics').addEventListener('touchstart', (e) => { lyrTouch = { y: e.touches[0].clientY, from: lyrY }; }, { passive: true });
$('#lyrics').addEventListener('touchmove', (e) => { if (!lyrTouch || $('#lyrics').classList.contains('plain')) return; userScrolledAt = Date.now(); lyrSet(lyrTouch.from + lyrTouch.y - e.touches[0].clientY, false); }, { passive: true });
const seek = $('#np-seek');
seek.addEventListener('pointerdown', () => { seek.dragging = true; });
seek.addEventListener('input', () => { paintRange(seek); $('#np-cur').textContent = fmtTime(seek.value / 1000 * (player.duration || 0)); });
seek.addEventListener('change', () => { const d = player.duration || 0; if (d) player.currentTime = seek.value / 1000 * d; seek.dragging = false; userScrolledAt = 0; lastLyric = -1; });
const vol = $('#np-vol'); vol.value = engine.s.volume; paintRange(vol);
vol.addEventListener('input', () => { engine.apply({ volume: +vol.value }); yt.volume = +vol.value; saveSound(); paintRange(vol); });
$('#np-mode')?.addEventListener('click', toggleSongMode);
$('#np-view')?.addEventListener('click', toggleNpView);
$('#kara-vol')?.addEventListener('input', (e) => { const k = 1 - +e.target.value; engine.apply({ karaoke: k, enabled: true }); if (k > 0) S.karaokeLvl = k; saveSettings(); saveSound(); syncKaraBar(); syncQuickChips(); });
$('#kara-off')?.addEventListener('click', () => setKaraoke(false));
$('#np-body').addEventListener('scroll', placeYT, { passive: true });
$('#np').addEventListener('transitionend', (e) => { if (e.target.id === 'np') placeYT(); });
const artWrap = $('#np-art-wrap');
artWrap.addEventListener('pointermove', (e) => {
  if (S.reduceMotion || matchMedia('(pointer: coarse)').matches) return;
  const r = artWrap.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
  $('#np-art').style.transform = `rotateY(${(px - 0.5) * 16}deg) rotateX(${(0.5 - py) * 16}deg)`;
  artWrap.style.setProperty('--gx', px * 100 + '%'); artWrap.style.setProperty('--gy', py * 100 + '%');
});
artWrap.addEventListener('pointerleave', () => { $('#np-art').style.transform = ''; });
$('#import-btn').addEventListener('click', () => $('#file-input').click());
$('#file-input').addEventListener('change', (e) => { importFiles(e.target.files); e.target.value = ''; });
$('#dive-btn').addEventListener('click', dive);
$('#intro-skip').addEventListener('click', skipIntro);
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragDepth++; $('#drop-zone').classList.add('on'); } });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('#drop-zone').classList.remove('on'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); dragDepth = 0; $('#drop-zone').classList.remove('on'); if (e.dataTransfer?.files?.length) importFiles(e.dataTransfer.files); });
window.addEventListener('paste', (e) => { if (e.target.closest?.('input, textarea')) return; const s = e.clipboardData?.getData('text') || ''; const l = parseLink(s); if (l && l.service !== 'web') addLink(s); });
window.addEventListener('keydown', (e) => {
  if (!$('#intro.gone')) { if (e.key === 'Enter' && $('#dive-btn.ready')) dive(); if (e.key === 'Escape') skipIntro(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); gs.input.focus(); return; }
  if (e.target.closest?.('input, textarea, select') && e.target.type !== 'range') return;
  if (e.key === '/') { e.preventDefault(); gs.input.focus(); }
  else if (e.key === ' ') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight' && e.shiftKey) next();
  else if (e.key === 'ArrowLeft' && e.shiftKey) prev();
  else if (e.key === 'ArrowRight') player.currentTime = Math.min(player.duration || 0, player.currentTime + 5);
  else if (e.key === 'ArrowLeft') player.currentTime = Math.max(0, player.currentTime - 5);
  else if (e.key.toLowerCase() === 'l') openNP('lyrics');
  else if (e.key.toLowerCase() === 'f') ($('#np.immersive') ? exitImmersive() : enterImmersive());
  else if (e.key === 'Escape') { if ($('#sheet-wrap.open')) closeSheet(); else if ($('#np.immersive')) exitImmersive(); else closeNP(); closeMenu(); }
});
if ('mediaSession' in navigator) {
  const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  h('play', () => player.play()); h('pause', () => player.pause()); h('previoustrack', prev); h('nexttrack', () => next());
  h('seekto', (d) => { player.currentTime = d.seekTime; });
}
window.addEventListener('hashchange', () => { closeSearch(); route(); });
window.addEventListener('scroll', closeMenu, true);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installPrompt = e; });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('#np.immersive')) exitImmersive(); });

/* ============================================================
   BOOT
   ============================================================ */
async function boot() {
  setLang(S.lang || defaultLang());
  try { [state.tracks, state.playlists, state.linked] = await Promise.all([db.all('tracks'), db.all('playlists'), db.all('linked')]); } catch (e) { console.warn('Storage unavailable', e); }
  state.tracks = state.tracks.filter((t) => t.kind !== 'demo');
  state.playlists.sort((a, b) => a.createdAt - b.createdAt);
  state.linked.sort((a, b) => a.addedAt - b.addedAt);
  state.recent = state.recent.filter((t) => t.kind !== 'demo');
  await applyAppearance();
  syncModeButtons(); syncQuickChips(); syncKaraBar(); updateBadge(); renderQueue(); renderLyrics();
  const first = !localStorage.getItem('ziam.seen2');
  store('ziam.seen2', 1);
  if (S.showIntro || first) playIntro(); else { $('#intro').classList.add('gone'); showApp(true); }
  loop();
  setSfx(S.sfx);
  document.addEventListener('pointerdown', () => { engine.init(); unlockSfx(); }, { once: true, capture: true });
  // load YouTube's player quietly in the background so the first full song starts fast
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  if (S.fullSongs) idle(() => yt.warm(), { timeout: 4000 });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
