// Lightweight Web Audio API Music Box & Tap Chime Synthesizer
// Designed for Mobile Chrome: initializes lazily only inside user gesture handlers.

const PENTATONIC_BELL_NOTES = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
];

// Gentle "Silent Night" melody [frequencyHz, durationBeats]
const SILENT_NIGHT_MELODY: Array<[number, number]> = [
  [392.0, 1.5],  // G4
  [440.0, 0.5],  // A4
  [392.0, 1.0],  // G4
  [329.63, 3.0], // E4
  [392.0, 1.5],  // G4
  [440.0, 0.5],  // A4
  [392.0, 1.0],  // G4
  [329.63, 3.0], // E4
  [587.33, 2.0], // D5
  [587.33, 1.0], // D5
  [493.88, 3.0], // B4
  [523.25, 2.0], // C5
  [523.25, 1.0], // C5
  [392.0, 3.0],  // G4
  [440.0, 2.0],  // A4
  [440.0, 1.0],  // A4
  [523.25, 1.5], // C5
  [493.88, 0.5], // B4
  [440.0, 1.0],  // A4
  [392.0, 1.5],  // G4
  [440.0, 0.5],  // A4
  [392.0, 1.0],  // G4
  [329.63, 3.0], // E4
];

class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private isMusicPlaying = false;
  private stepIndex = 0;
  private timerId: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, volume = 0.08, decay = 1.6, overtone = 2.0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Fundamental sine (warm music-box tine)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + decay + 0.05);

    // Delicate metallic bell overtone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * overtone, now);

    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(volume * 0.25, now + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + decay * 0.45);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now);
    osc2.stop(now + decay * 0.5);
  }

  public playTapChime(special = false) {
    if (!this.isMusicPlaying && !this.ctx) {
      // Only play tap chimes if audio has been enabled by user toggle
      return;
    }
    if (!this.isMusicPlaying) return;

    if (special) {
      // Magical arpeggio for tapping the top star!
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((n, idx) => {
        window.setTimeout(() => {
          this.playTone(n, 0.07, 1.4, 3.0);
        }, idx * 65);
      });
    } else {
      const note =
        PENTATONIC_BELL_NOTES[Math.floor(Math.random() * PENTATONIC_BELL_NOTES.length)];
      this.playTone(note, 0.065, 1.1, 2.0);
    }
  }

  public setPlaying(enabled: boolean) {
    this.isMusicPlaying = enabled;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }

    if (enabled) {
      this.ensureContext();
      this.scheduleNextNote();
    }
  }

  private scheduleNextNote() {
    if (!this.isMusicPlaying) return;

    const [freq, beats] = SILENT_NIGHT_MELODY[this.stepIndex];
    this.playTone(freq, 0.065, Math.max(1.4, beats * 0.65), 2.0);
    // Soft low accompaniment fifth on downbeats
    if (this.stepIndex % 4 === 0) {
      this.playTone(freq * 0.5, 0.035, 2.1, 1.5);
    }

    this.stepIndex = (this.stepIndex + 1) % SILENT_NIGHT_MELODY.length;
    const beatMs = 460;
    this.timerId = window.setTimeout(() => {
      this.scheduleNextNote();
    }, beats * beatMs);
  }

  public dispose() {
    this.setPlaying(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const musicBox = new ChristmasMusicBox();
