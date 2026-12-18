// Ziam for iPhone: the app shows this same web design, but full songs are played by the iPhone
// itself (Apple Music), so they keep going on the lock screen, use the Dynamic Island's
// previous / next buttons and follow the iPhone's own Equalizer and audio quality settings.
// In Safari none of this exists and the site works exactly as before.

export const IN_APP = !!window.ZIAM_NATIVE && !!window.webkit?.messageHandlers?.ziam;

const post = (msg) => { try { window.webkit.messageHandlers.ziam.postMessage(msg); } catch {} };
const item = (t) => ({ title: t.title || '', artist: t.artist || '', album: t.album || '', duration: Math.round(t.duration || t.fullDuration || 0) });

/** Same shape as the YouTube player, so the rest of the app doesn't care which one plays. */
export class NativePlayer extends EventTarget {
  constructor() {
    super();
    this._t = 0; this._d = 0; this._paused = true; this._at = 0; this._pending = null;
    window.__ziamNative = (e) => this._event(e);
  }
  /** Play `list[index]` and hand the iPhone the songs after it, so the lock screen can skip on its own. */
  load(list, index, { autoplay = true } = {}) {
    this._pending?.(false);
    const id = Date.now() + Math.random();
    this._t = 0; this._d = list[index]?.duration || 0; this._base = index;
    return new Promise((res) => {
      this._pending = res; this._pendingId = id;
      post({ cmd: 'play', id, autoplay, index, items: list.slice(index, index + 25).map(item) });
      setTimeout(() => { if (this._pendingId === id) { this._pending = null; res(false); } }, 25000);
    });
  }
  play() { post({ cmd: 'resume' }); this._paused = false; this.dispatchEvent(new Event('play')); return Promise.resolve(); }
  pause() { post({ cmd: 'pause' }); }
  stop() { if (!this._paused || this._d) post({ cmd: 'stop' }); this._paused = true; this._t = 0; this._d = 0; }
  get paused() { return this._paused; }
  get currentTime() { return this._paused ? this._t : this._t + (performance.now() - this._at) / 1000 * (this.playbackRate || 1); }
  set currentTime(v) { this._t = v; this._at = performance.now(); post({ cmd: 'seek', t: v }); }
  get duration() { return this._d; }
  set volume(_) {} // the side buttons set the volume
  get volume() { return 1; }

  _event(e) {
    switch (e.type) {
      case 'loaded':
        if (e.id === this._pendingId && this._pending) { const r = this._pending; this._pending = null; r(!!e.ok); }
        break;
      case 'state': {
        const was = this._paused;
        this._t = e.t || 0; this._d = e.d || this._d; this._at = performance.now(); this._paused = !e.playing;
        if (was !== this._paused) this.dispatchEvent(new Event(this._paused ? 'pause' : 'play'));
        if (was && !this._paused) this.dispatchEvent(new Event('loadedmetadata'));
        break;
      }
      case 'track': this.dispatchEvent(Object.assign(new Event('track'), { offset: e.offset })); break;
      case 'ended': this._paused = true; this.dispatchEvent(new Event('pause')); this.dispatchEvent(new Event('ended')); break;
      case 'route': this.dispatchEvent(Object.assign(new Event('route'), { name: e.name, kind: e.kind })); break;
      case 'needsSubscription': this.dispatchEvent(new Event('needsSubscription')); break;
    }
  }
}

export const nativeCmd = post;
