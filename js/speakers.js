// Live speaker map: draws a MacBook, a Windows laptop or headphones and lights up
// where each sound change happens. The light follows the real left/right audio levels.

export const DEVICES = [
  { id: 'mac', name: 'MacBook' },
  { id: 'win', name: 'Windows PC' },
  { id: 'hp', name: 'Headphones' },
];

export const defaultDevice = () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? 'mac' : 'win');

// Where the drivers sit in each drawing (viewBox 400 × 270)
const SPOTS = {
  mac: { bass: [[60, 208], [340, 208]], high: [[62, 192], [338, 192]], voice: [200, 96], span: 140, y: 205 },
  win: { bass: [[88, 252], [312, 252]], high: [[96, 186], [304, 186]], voice: [200, 96], span: 120, y: 240 },
  hp:  { bass: [[95, 178], [305, 178]], high: [[95, 178], [305, 178]], voice: [200, 150], span: 110, y: 178 },
};

const LABELS = {
  mac: { bass: 'Bass → the force-cancelling woofers under the grilles beside the keyboard', high: 'Treble & clarity → the tweeters at the top of the side grilles', volume: 'Volume → all six speakers on both sides', space: '8D & spatial → the sound travels between the left and right grilles', voice: 'Vocals → the centre image, between both speakers', all: 'Live view of your MacBook speakers' },
  win: { bass: 'Bass → the speakers firing down from the front corners', high: 'Treble & clarity → the grilles above the keyboard', volume: 'Volume → both speakers', space: '8D & spatial → the sound travels from the left speaker to the right', voice: 'Vocals → the centre image, between both speakers', all: 'Live view of your laptop speakers' },
  hp:  { bass: 'Bass → the big drivers inside each ear cup', high: 'Treble & clarity → the centre of each driver', volume: 'Volume → both ear cups', space: '8D & spatial → the sound circles around your head', voice: 'Vocals → the centre of your head', all: 'Live view of your headphones' },
};

const grille = (pts) => `<polygon points="${pts}" fill="url(#spk-dots)" stroke="rgba(255,255,255,.18)" stroke-width="1"/>`;

function deviceArt(id) {
  if (id === 'hp') return `
    <circle cx="200" cy="150" r="62" fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.12)"/>
    <path d="M200 92c-14 0-22 10-22 24 0 10 5 16 9 20l-2 12h30l-2-12c4-4 9-10 9-20 0-14-8-24-22-24z" fill="rgba(255,255,255,.08)"/>
    <path d="M78 170 C78 40 322 40 322 170" fill="none" stroke="url(#spk-metal)" stroke-width="14" stroke-linecap="round"/>
    <path d="M86 168 C86 56 314 56 314 168" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
    <rect x="58" y="120" width="74" height="116" rx="34" fill="url(#spk-body)" stroke="rgba(255,255,255,.2)"/>
    <rect x="268" y="120" width="74" height="116" rx="34" fill="url(#spk-body)" stroke="rgba(255,255,255,.2)"/>
    <circle cx="95" cy="178" r="26" fill="url(#spk-dots)" stroke="rgba(255,255,255,.15)"/>
    <circle cx="305" cy="178" r="26" fill="url(#spk-dots)" stroke="rgba(255,255,255,.15)"/>
    <text x="95" y="256" class="spk-lr">L</text><text x="305" y="256" class="spk-lr">R</text>`;
  const mac = id === 'mac';
  return `
    <rect x="68" y="8" width="264" height="170" rx="${mac ? 12 : 6}" fill="url(#spk-body)" stroke="rgba(255,255,255,.22)"/>
    <rect x="${mac ? 76 : 73}" y="${mac ? 16 : 13}" width="${mac ? 248 : 254}" height="${mac ? 152 : 154}" rx="${mac ? 5 : 2}" fill="url(#spk-screen)"/>
    ${mac ? '<rect x="186" y="16" width="28" height="7" rx="3.5" fill="#050507"/>' : '<circle cx="200" cy="10.5" r="1.6" fill="#333"/><rect x="73" y="157" width="254" height="10" fill="rgba(0,0,0,.35)"/><rect x="194" y="159" width="12" height="6" rx="1.5" fill="rgba(255,255,255,.35)"/>'}
    <polygon points="40,180 360,180 386,250 14,250" fill="url(#spk-deck)" stroke="rgba(255,255,255,.2)"/>
    <polygon points="${mac ? '96,186 304,186 314,224 86,224' : '84,194 316,194 328,228 72,228'}" fill="rgba(0,0,0,.42)" rx="4"/>
    ${Array.from({ length: 4 }, (_, r) => { const y = (mac ? 190 : 198) + r * (mac ? 8.6 : 7.6), inset = (mac ? 92 : 80) - r * 2.6; return `<line x1="${inset + 6}" y1="${y + 3}" x2="${400 - inset - 6}" y2="${y + 3}" stroke="rgba(255,255,255,.1)" stroke-width="5" stroke-dasharray="11 3"/>`; }).join('')}
    <polygon points="${mac ? '160,229 240,229 244,246 156,246' : '166,232 234,232 237,247 163,247'}" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.14)"/>
    ${mac ? grille('50,186 84,186 76,224 40,224') + grille('316,186 350,186 360,224 324,224')
          : grille('92,183 308,183 309,189 91,189') + '<rect x="58" y="250" width="60" height="4" rx="2" fill="rgba(255,255,255,.25)"/><rect x="282" y="250" width="60" height="4" rx="2" fill="rgba(255,255,255,.25)"/>'}
    <text x="${mac ? 60 : 88}" y="${mac ? 242 : 266}" class="spk-lr">L</text><text x="${mac ? 340 : 312}" y="${mac ? 242 : 266}" class="spk-lr">R</text>`;
}

export function speakerMapHTML(device, compact = false) {
  const tabs = DEVICES.map((d) => `<button data-spk-dev="${d.id}" class="${d.id === device ? 'on' : ''}">${d.name}</button>`).join('');
  return `<div class="spk-map ${compact ? 'compact' : ''}" data-device="${device}">
    ${compact ? '' : `<div class="seg lg-panel spk-tabs">${tabs}</div>`}
    <svg viewBox="0 0 400 270" class="spk-svg" aria-hidden="true">
      <defs>
        <pattern id="spk-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="rgba(255,255,255,.28)"/></pattern>
        <linearGradient id="spk-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4a52"/><stop offset="1" stop-color="#1c1c21"/></linearGradient>
        <linearGradient id="spk-deck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55555d"/><stop offset="1" stop-color="#2a2a30"/></linearGradient>
        <linearGradient id="spk-metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a3a42"/><stop offset=".5" stop-color="#8a8a94"/><stop offset="1" stop-color="#3a3a42"/></linearGradient>
        <linearGradient id="spk-screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1230"/><stop offset=".55" stop-color="#2a1145"/><stop offset="1" stop-color="#0a0a12"/></linearGradient>
        <radialGradient id="spk-gb"><stop offset="0" stop-color="#ff4fd8" stop-opacity="1"/><stop offset=".35" stop-color="#bf5af2" stop-opacity=".75"/><stop offset="1" stop-color="#5e5ce6" stop-opacity="0"/></radialGradient>
        <radialGradient id="spk-gh"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset=".3" stop-color="#64d2ff" stop-opacity=".8"/><stop offset="1" stop-color="#0a84ff" stop-opacity="0"/></radialGradient>
        <radialGradient id="spk-gv"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".4" stop-color="#ffd60a" stop-opacity=".6"/><stop offset="1" stop-color="#ff9f0a" stop-opacity="0"/></radialGradient>
        <radialGradient id="spk-gs"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset=".3" stop-color="#30d158" stop-opacity=".75"/><stop offset="1" stop-color="#30d158" stop-opacity="0"/></radialGradient>
      </defs>
      ${deviceArt(device)}
      <g class="spk-glow" style="mix-blend-mode:screen">
        <circle class="g-voice" r="0" fill="url(#spk-gv)"/>
        <circle class="g-bl" r="0" fill="url(#spk-gb)"/><circle class="g-br" r="0" fill="url(#spk-gb)"/>
        <circle class="g-hl" r="0" fill="url(#spk-gh)"/><circle class="g-hr" r="0" fill="url(#spk-gh)"/>
        <circle class="g-src" r="0" fill="url(#spk-gs)"/>
      </g>
    </svg>
    <div class="spk-cap"><b class="spk-focus"></b><span class="spk-note"></span></div>
  </div>`;
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const FOCUS = { bass: 'bass', subBass: 'bass', treble: 'high', clear: 'high', eightD: 'space', eightDRate: 'space', spatial: 'space', width: 'space', reverb: 'space', room: 'space', volume: 'volume', boost: 'volume', preamp: 'volume', normalize: 'volume', karaoke: 'voice' };
export const focusFor = (key) => FOCUS[key] || null;

/** Animates every visible .spk-map; call once per frame. */
export class SpeakerMaps {
  constructor() { this.focus = 'all'; this.sm = { bl: 0, br: 0, hl: 0, hr: 0, pan: 0, v: 0 }; this.focusAt = 0; }
  setFocus(f) { if (f) { this.focus = f; this.focusAt = performance.now(); } }

  frame(s, lv, fx, now) {
    const maps = document.querySelectorAll('.spk-map');
    if (!maps.length) return;
    const t = now / 1000, hp = s.enabled && s.headphones, on = s.enabled;
    // settings → how strong (and how concentrated) each highlight is
    const bassAmt = on ? clamp((Math.max(0, s.bass) + (hp ? s.subBass : 0)) / 30) : 0;
    const highAmt = on ? clamp((Math.max(0, s.treble) + (s.clear ? 5 : 0)) / 14) : 0;
    const volAmt = clamp((s.volume || 0) * (on ? s.boost || 1 : 1) / 2.4);
    const spaceAmt = on ? clamp(Math.max(s.eightD, hp ? s.spatial : 0, (s.width - 1) * 0.6)) : 0;
    const voiceAmt = on ? 1 - clamp(s.karaoke || 0) : 1;
    // live levels, or a gentle simulation when the audio can't be measured (paused / YouTube)
    let L, R, live = !!lv;
    if (lv) { L = lv.l; R = lv.r; }
    else {
      const pan = on ? s.eightD * Math.sin(t * Math.PI * 2 * s.eightDRate) : 0;
      const beat = 0.55 + 0.25 * Math.max(0, Math.sin(t * 7.5)) ** 4;
      const k = 0.75;
      L = { bass: beat * k * (1 - pan * 0.8), high: 0.35 * k * (1 - pan * 0.8), all: 0.4 * k * (1 - pan * 0.8) };
      R = { bass: beat * k * (1 + pan * 0.8), high: 0.35 * k * (1 + pan * 0.8), all: 0.4 * k * (1 + pan * 0.8) };
    }
    const sm = this.sm, ease = (k, v) => { sm[k] += (v - sm[k]) * 0.35; return sm[k]; };
    const bl = ease('bl', L.bass), br = ease('br', R.bass), hl = ease('hl', L.high), hr = ease('hr', R.high);
    const sum = L.all + R.all + 1e-4, pan = ease('pan', clamp((R.all - L.all) / sum * 2.2, -1, 1)), v = ease('v', (L.all + R.all) / 2);
    const f = this.focus;
    const dim = (k) => (f === 'all' || f === k ? 1 : 0.28);

    for (const m of maps) {
      const dev = m.dataset.device, sp = SPOTS[dev];
      const q = (c) => m.querySelector(c);
      // stronger setting → tighter, brighter light ("more concentrated")
      const bass = (amt, lvl) => [(26 + 62 * (1 - amt * 0.62)) * (0.7 + lvl * 0.6), clamp((0.3 + amt * 0.7) * (0.55 + lvl * 1.1)) * dim('bass')];
      const [rbl, obl] = bass(Math.max(bassAmt, f === 'volume' ? volAmt * 0.5 : 0), bl), [rbr, obr] = bass(Math.max(bassAmt, f === 'volume' ? volAmt * 0.5 : 0), br);
      const hi = (lvl) => [(12 + 30 * (1 - highAmt * 0.6)) * (0.7 + lvl * 0.9), clamp((0.25 + highAmt * 0.75) * (0.5 + lvl * 1.4)) * dim('high')];
      const [rhl, ohl] = hi(hl), [rhr, ohr] = hi(hr);
      const vb = f === 'volume' ? 0.5 + volAmt : 0;
      setC(q('.g-bl'), sp.bass[0], rbl + vb * 14, Math.max(obl, f === 'volume' ? clamp(volAmt * (0.4 + bl)) : 0));
      setC(q('.g-br'), sp.bass[1], rbr + vb * 14, Math.max(obr, f === 'volume' ? clamp(volAmt * (0.4 + br)) : 0));
      setC(q('.g-hl'), sp.high[0], rhl, dev === 'hp' ? ohl * 0.8 : ohl);
      setC(q('.g-hr'), sp.high[1], rhr, dev === 'hp' ? ohr * 0.8 : ohr);
      // vocals in the centre (fades as karaoke removes them)
      setC(q('.g-voice'), sp.voice, (dev === 'hp' ? 34 : 46) * (0.6 + v * 0.9), (f === 'voice' ? 0.95 : 0.25) * voiceAmt * clamp(0.4 + v * 1.4));
      // the moving sound source (8D / spatial)
      const showSrc = spaceAmt > 0.02 || f === 'space';
      const x = 200 + pan * sp.span, y = sp.y - (dev === 'hp' ? Math.cos(t * Math.PI * 2 * (s.eightDRate || 0.15)) * 46 * s.eightD : 0);
      setC(q('.g-src'), [x, y], showSrc ? 16 + 26 * (1 - spaceAmt * 0.5) : 0, showSrc ? clamp(0.3 + spaceAmt * 0.7) * dim('space') : 0);
      const cap = q('.spk-focus'), note = q('.spk-note');
      const txt = LABELS[dev][f] || LABELS[dev].all;
      if (cap.textContent !== txt) cap.textContent = txt;
      const nt = live ? 'Live — following your music' : fx ? 'Press play to see it live' : 'Preview of the effect — full YouTube songs can’t be processed';
      if (note.textContent !== nt) note.textContent = nt;
      m.classList.toggle('live', live);
    }
  }
}

function setC(el, [x, y], r, o) {
  if (!el) return;
  el.setAttribute('cx', x.toFixed(1)); el.setAttribute('cy', y.toFixed(1));
  el.setAttribute('r', Math.max(0, r).toFixed(1)); el.setAttribute('opacity', clamp(o).toFixed(3));
}
