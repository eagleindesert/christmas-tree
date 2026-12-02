// Pre-rendered Soundtrack Player (Pure HTMLAudioElement pipeline)
// Uses the browser's hardware-buffered media decoder instead of real-time Web Audio synthesis,
// preventing audio crackling/dropouts on Desktop Chrome and during 60fps screen recording.

const BGM_SRC = './audio/jingle-bells-jazz.mp3';
const TAP_CHIME_SRC = './audio/chime-tap.mp3';
const STAR_CHIME_SRC = './audio/chime-star.mp3';

const BGM_TARGET_VOLUME = 0.72;
const TAP_CHIME_VOLUME = 0.45;
const STAR_CHIME_VOLUME = 0.58;
const CHIME_POOL_SIZE = 3;

class ChristmasSoundtrackPlayer {
  private bgm: HTMLAudioElement | null = null;
  private tapPool: HTMLAudioElement[] = [];
  private starPool: HTMLAudioElement[] = [];
  private tapCursor = 0;
  private starCursor = 0;

  private isMusicPlaying = false;
  private fadeTimerId: number | null = null;

  private ensureAudioElements(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }

    if (!this.bgm) {
      const bgm = new Audio(BGM_SRC);
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.volume = 0;
      this.bgm = bgm;
    }

    if (this.tapPool.length === 0) {
      for (let i = 0; i < CHIME_POOL_SIZE; i++) {
        const el = new Audio(TAP_CHIME_SRC);
        el.preload = 'auto';
        el.volume = TAP_CHIME_VOLUME;
        this.tapPool.push(el);
      }
    }

    if (this.starPool.length === 0) {
      for (let i = 0; i < 2; i++) {
        const el = new Audio(STAR_CHIME_SRC);
        el.preload = 'auto';
        el.volume = STAR_CHIME_VOLUME;
        this.starPool.push(el);
      }
    }

    return this.bgm;
  }

  private clearFade() {
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
  }

  private fadeVolume(audio: HTMLAudioElement, target: number, durationMs: number, onDone?: () => void) {
    this.clearFade();
    const startVol = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / 20));
    let step = 0;

    this.fadeTimerId = window.setInterval(() => {
      step += 1;
      const progress = Math.min(1, step / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * progress));

      if (progress >= 1) {
        this.clearFade();
        onDone?.();
      }
    }, 20);
  }

  public playTapChime(special = false) {
    if (!this.isMusicPlaying) return;
    this.ensureAudioElements();

    const pool = special ? this.starPool : this.tapPool;
    if (pool.length === 0) return;

    const cursor = special ? this.starCursor++ : this.tapCursor++;
    const clip = pool[cursor % pool.length];
    clip.volume = special ? STAR_CHIME_VOLUME : TAP_CHIME_VOLUME;
    try {
      clip.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
    clip.play().catch(() => {});
  }

  public setPlaying(enabled: boolean) {
    this.isMusicPlaying = enabled;
    const bgm = this.ensureAudioElements();
    if (!bgm) return;

    if (enabled) {
      bgm.volume = 0;
      const playPromise = bgm.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (this.isMusicPlaying) {
              this.fadeVolume(bgm, BGM_TARGET_VOLUME, 260);
            }
          })
          .catch(() => {});
      } else {
        this.fadeVolume(bgm, BGM_TARGET_VOLUME, 260);
      }
    } else {
      this.fadeVolume(bgm, 0, 200, () => {
        if (!this.isMusicPlaying && this.bgm) {
          this.bgm.pause();
        }
      });
    }
  }

  public dispose() {
    this.isMusicPlaying = false;
    this.clearFade();

    if (this.bgm) {
      this.bgm.pause();
      this.bgm.src = '';
      this.bgm = null;
    }
    for (const clip of [...this.tapPool, ...this.starPool]) {
      clip.pause();
      clip.src = '';
    }
    this.tapPool = [];
    this.starPool = [];
  }
}

export const musicBox = new ChristmasSoundtrackPlayer();
