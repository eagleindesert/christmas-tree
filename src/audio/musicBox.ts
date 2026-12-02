// Lightweight, Glitches-Free Jazz Piano Trio Synthesizer for "Jingle Bells" (F Major Swing)
// Optimized for Mobile Chrome + 60fps WebGL coexistence:
// - Custom PeriodicWave Rhodes & Upright Bass oscillators (1 osc + 1 gain per voice!)
// - Persistent shared instrument buses (LPF + StereoPanner created ONCE, never per note)
// - Ultra-lightweight Stereo Cross-Feedback Ambient Delay (replaces heavy ConvolverNode FFT)
// - Explicit onended node disconnect (zero AudioNode accumulation/GC spikes)
// - Beat-by-beat lookahead scheduler with background-tab drift recovery

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const N = {
  D2: 38, Eb2: 39, E2: 40, F2: 41, Fs2: 42, G2: 43, Ab2: 44, A2: 45, Bb2: 46, B2: 47,
  C3: 48, Db3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, G3: 55, Ab3: 56, A3: 57, Bb3: 58, B3: 59,
  C4: 60, Db4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, G4: 67, Ab4: 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81, Bb5: 82,
  C6: 84, D6: 86, E6: 88, F6: 89, G6: 91, A6: 93,
} as const;

// Lush 4-note Jazz Piano Voicings (7th / 9th / 13th)
const CHORDS = {
  Fmaj9:  [N.F3, N.A3, N.E4, N.G4],
  Fmaj7:  [N.F3, N.A3, N.C4, N.E4],
  F7:     [N.F3, N.A3, N.Eb4, N.G4],
  F69:    [N.F3, N.A3, N.D4, N.G4],
  Dm9:    [N.D3, N.F3, N.C4, N.E4],
  D7b9:   [N.Fs3, N.C4, N.Eb4, N.A4],
  D7alt:  [N.Fs3, N.C4, N.F4, N.Bb4],
  Gm9:    [N.G3, N.Bb3, N.F4, N.A4],
  Gm7:    [N.G3, N.Bb3, N.D4, N.F4],
  G9:     [N.F3, N.A3, N.B3, N.D4],
  C13:    [N.E3, N.A3, N.Bb3, N.D4],
  C9:     [N.E3, N.G3, N.Bb3, N.D4],
  C7b9:   [N.E3, N.Bb3, N.Db4, N.G4],
  Bbmaj7: [N.Bb3, N.D4, N.F4, N.A4],
  Bb6:    [N.Bb3, N.D4, N.G4, N.C5],
  Bdim7:  [N.B3, N.D4, N.F4, N.Ab4],
  Am7:    [N.A3, N.C4, N.E4, N.G4],
  FoverC: [N.C3, N.A3, N.E4, N.G4],
} as const;

type ChordName = keyof typeof CHORDS;

interface MelodyNote {
  beat: number;
  midi: number;
  dur: number;
  vel?: number;
}

interface CompHit {
  beat: number;
  chord: ChordName;
  dur: number;
  vel?: number;
}

interface JazzBar {
  bass: [number, number, number, number];
  comp: CompHit[];
  melody: MelodyNote[];
}

const INTRO_BARS: JazzBar[] = [
  {
    bass: [N.F2, N.G2, N.A2, N.C3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.5, vel: 0.72 },
      { beat: 2.64, chord: 'F69', dur: 1.1, vel: 0.55 },
    ],
    melody: [
      { beat: 0, midi: N.C5, dur: 1.2, vel: 0.48 },
      { beat: 2.64, midi: N.A4, dur: 1.1, vel: 0.45 },
    ],
  },
  {
    bass: [N.D2, N.E2, N.F2, N.A2],
    comp: [
      { beat: 0, chord: 'Dm9', dur: 1.6, vel: 0.68 },
      { beat: 2.64, chord: 'Dm9', dur: 1.1, vel: 0.52 },
    ],
    melody: [
      { beat: 0, midi: N.G4, dur: 1.2, vel: 0.45 },
      { beat: 2.64, midi: N.F4, dur: 1.0, vel: 0.42 },
    ],
  },
  {
    bass: [N.G2, N.A2, N.Bb2, N.B2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.70 },
      { beat: 2.64, chord: 'Gm7', dur: 1.1, vel: 0.54 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 1.4, vel: 0.48 },
      { beat: 2, midi: N.G4, dur: 1.4, vel: 0.45 },
    ],
  },
  {
    bass: [N.C3, N.Bb2, N.A2, N.G2],
    comp: [
      { beat: 0, chord: 'C13', dur: 1.6, vel: 0.72 },
      { beat: 2, chord: 'C7b9', dur: 1.6, vel: 0.64 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.9, vel: 0.52 },
      { beat: 1, midi: N.G4, dur: 0.9, vel: 0.50 },
      { beat: 2, midi: N.E4, dur: 0.9, vel: 0.48 },
      { beat: 3, midi: N.G4, dur: 0.9, vel: 0.55 },
    ],
  },
];

const MAIN_LOOP_BARS: JazzBar[] = [
  // === CHORUS (Bars 1-8) ===
  {
    bass: [N.F2, N.A2, N.C3, N.A2],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.5, vel: 0.78 },
      { beat: 2.64, chord: 'Fmaj7', dur: 1.1, vel: 0.56 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.88 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.82 },
      { beat: 2, midi: N.A4, dur: 1.75, vel: 0.92 },
    ],
  },
  {
    bass: [N.F2, N.E2, N.D2, N.Fs2],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.5, vel: 0.74 },
      { beat: 2, chord: 'D7b9', dur: 1.6, vel: 0.66 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.82 },
      { beat: 2, midi: N.A4, dur: 1.75, vel: 0.92 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.C3, N.E2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.72 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.C5, dur: 0.90, vel: 0.95 },
      { beat: 2, midi: N.F4, dur: 1.40, vel: 0.84 },
      { beat: 3.64, midi: N.G4, dur: 0.45, vel: 0.78 },
    ],
  },
  {
    bass: [N.F2, N.A2, N.C3, N.Eb3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.8, vel: 0.78 },
      { beat: 2, chord: 'F7', dur: 1.6, vel: 0.68 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 2.9, vel: 0.92 },
      { beat: 3, midi: N.C5, dur: 0.45, vel: 0.46 },
      { beat: 3.64, midi: N.A4, dur: 0.40, vel: 0.44 },
    ],
  },
  {
    bass: [N.Bb2, N.D3, N.F3, N.B2],
    comp: [
      { beat: 0, chord: 'Bbmaj7', dur: 1.8, vel: 0.80 },
      { beat: 2.64, chord: 'Bdim7', dur: 1.1, vel: 0.68 },
    ],
    melody: [
      { beat: 0, midi: N.Bb4, dur: 0.85, vel: 0.92 },
      { beat: 1, midi: N.Bb4, dur: 0.85, vel: 0.84 },
      { beat: 2, midi: N.Bb4, dur: 1.35, vel: 0.88 },
      { beat: 3.64, midi: N.Bb4, dur: 0.45, vel: 0.78 },
    ],
  },
  {
    bass: [N.C3, N.A2, N.D3, N.A2],
    comp: [
      { beat: 0, chord: 'FoverC', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'Dm9', dur: 1.6, vel: 0.72 },
    ],
    melody: [
      { beat: 0, midi: N.Bb4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.88 },
      { beat: 2, midi: N.A4, dur: 0.85, vel: 0.82 },
      { beat: 3, midi: N.A4, dur: 0.55, vel: 0.78 },
      { beat: 3.64, midi: N.A4, dur: 0.42, vel: 0.76 },
    ],
  },
  {
    bass: [N.G2, N.B2, N.D3, N.F3],
    comp: [
      { beat: 0, chord: 'G9', dur: 1.7, vel: 0.76 },
      { beat: 2.64, chord: 'G9', dur: 1.1, vel: 0.62 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.88 },
      { beat: 1, midi: N.G4, dur: 0.85, vel: 0.84 },
      { beat: 2, midi: N.G4, dur: 0.85, vel: 0.82 },
      { beat: 3, midi: N.A4, dur: 0.85, vel: 0.88 },
    ],
  },
  {
    bass: [N.C3, N.G2, N.E2, N.G2],
    comp: [
      { beat: 0, chord: 'C9', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.78 },
    ],
    melody: [
      { beat: 0, midi: N.G4, dur: 1.75, vel: 0.86 },
      { beat: 2, midi: N.C5, dur: 1.75, vel: 0.96 },
    ],
  },

  // === CHORUS (Bars 9-16) ===
  {
    bass: [N.F2, N.A2, N.C3, N.D3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.5, vel: 0.78 },
      { beat: 2.64, chord: 'F69', dur: 1.1, vel: 0.58 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.90 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.84 },
      { beat: 2, midi: N.A4, dur: 1.75, vel: 0.92 },
    ],
  },
  {
    bass: [N.D3, N.C3, N.A2, N.Fs2],
    comp: [
      { beat: 0, chord: 'Dm9', dur: 1.5, vel: 0.74 },
      { beat: 2, chord: 'D7alt', dur: 1.6, vel: 0.68 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.82 },
      { beat: 2, midi: N.A4, dur: 1.75, vel: 0.92 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.C3, N.E2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.72 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.C5, dur: 0.90, vel: 0.96 },
      { beat: 2, midi: N.F4, dur: 1.40, vel: 0.84 },
      { beat: 3.64, midi: N.G4, dur: 0.45, vel: 0.80 },
    ],
  },
  {
    bass: [N.F2, N.A2, N.C3, N.Eb3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.8, vel: 0.78 },
      { beat: 2, chord: 'F7', dur: 1.6, vel: 0.70 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 2.9, vel: 0.92 },
      { beat: 3.64, midi: N.A4, dur: 0.40, vel: 0.50 },
    ],
  },
  {
    bass: [N.Bb2, N.D3, N.F3, N.B2],
    comp: [
      { beat: 0, chord: 'Bbmaj7', dur: 1.8, vel: 0.80 },
      { beat: 2.64, chord: 'Bdim7', dur: 1.1, vel: 0.68 },
    ],
    melody: [
      { beat: 0, midi: N.Bb4, dur: 0.85, vel: 0.92 },
      { beat: 1, midi: N.Bb4, dur: 0.85, vel: 0.84 },
      { beat: 2, midi: N.Bb4, dur: 1.35, vel: 0.88 },
      { beat: 3.64, midi: N.Bb4, dur: 0.45, vel: 0.78 },
    ],
  },
  {
    bass: [N.A2, N.C3, N.D3, N.Fs2],
    comp: [
      { beat: 0, chord: 'Am7', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'D7b9', dur: 1.6, vel: 0.72 },
    ],
    melody: [
      { beat: 0, midi: N.Bb4, dur: 0.85, vel: 0.86 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.88 },
      { beat: 2, midi: N.A4, dur: 0.85, vel: 0.82 },
      { beat: 3, midi: N.A4, dur: 0.55, vel: 0.78 },
      { beat: 3.64, midi: N.A4, dur: 0.42, vel: 0.76 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.C3, N.E2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.78 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.78 },
    ],
    melody: [
      { beat: 0, midi: N.C5, dur: 0.85, vel: 0.94 },
      { beat: 1, midi: N.C5, dur: 0.85, vel: 0.88 },
      { beat: 2, midi: N.Bb4, dur: 0.85, vel: 0.88 },
      { beat: 3, midi: N.G4, dur: 0.85, vel: 0.84 },
    ],
  },
  {
    bass: [N.F2, N.D2, N.G2, N.C3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.7, vel: 0.80 },
      { beat: 2, chord: 'Gm9', dur: 0.85, vel: 0.62 },
      { beat: 3, chord: 'C13', dur: 0.85, vel: 0.64 },
    ],
    melody: [
      { beat: 0, midi: N.F4, dur: 2.8, vel: 0.92 },
    ],
  },

  // === VERSE (Bars 17-24): "Dashing through the snow..." ===
  {
    bass: [N.F2, N.A2, N.C3, N.A2],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.6, vel: 0.72 },
      { beat: 2.64, chord: 'F69', dur: 1.1, vel: 0.56 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 0.85, vel: 0.78 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.90 },
      { beat: 2, midi: N.G4, dur: 0.85, vel: 0.84 },
      { beat: 3, midi: N.F4, dur: 0.85, vel: 0.82 },
    ],
  },
  {
    bass: [N.F2, N.G2, N.A2, N.D2],
    comp: [
      { beat: 0, chord: 'Fmaj7', dur: 1.6, vel: 0.70 },
      { beat: 2.64, chord: 'Dm9', dur: 1.1, vel: 0.58 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 2.5, vel: 0.82 },
      { beat: 3, midi: N.C4, dur: 0.55, vel: 0.74 },
      { beat: 3.64, midi: N.C4, dur: 0.42, vel: 0.74 },
    ],
  },
  {
    bass: [N.F2, N.A2, N.C3, N.Eb3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.6, vel: 0.74 },
      { beat: 2.64, chord: 'F7', dur: 1.1, vel: 0.62 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 0.85, vel: 0.78 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.90 },
      { beat: 2, midi: N.G4, dur: 0.85, vel: 0.84 },
      { beat: 3, midi: N.F4, dur: 0.85, vel: 0.82 },
    ],
  },
  {
    bass: [N.Bb2, N.A2, N.G2, N.F2],
    comp: [
      { beat: 0, chord: 'Bbmaj7', dur: 1.8, vel: 0.76 },
      { beat: 2.64, chord: 'Bb6', dur: 1.1, vel: 0.60 },
    ],
    melody: [
      { beat: 0, midi: N.D4, dur: 2.8, vel: 0.84 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.D3, N.A2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.74 },
      { beat: 2.64, chord: 'Gm7', dur: 1.1, vel: 0.60 },
    ],
    melody: [
      { beat: 0, midi: N.D4, dur: 0.85, vel: 0.80 },
      { beat: 1, midi: N.Bb4, dur: 0.85, vel: 0.92 },
      { beat: 2, midi: N.A4, dur: 0.85, vel: 0.86 },
      { beat: 3, midi: N.G4, dur: 0.85, vel: 0.84 },
    ],
  },
  {
    bass: [N.C3, N.B2, N.Bb2, N.G2],
    comp: [
      { beat: 0, chord: 'C9', dur: 1.8, vel: 0.74 },
      { beat: 2.64, chord: 'C13', dur: 1.1, vel: 0.64 },
    ],
    melody: [
      { beat: 0, midi: N.E4, dur: 2.8, vel: 0.84 },
    ],
  },
  {
    bass: [N.C3, N.G2, N.E2, N.G2],
    comp: [
      { beat: 0, chord: 'C13', dur: 1.6, vel: 0.76 },
      { beat: 2, chord: 'C7b9', dur: 1.6, vel: 0.68 },
    ],
    melody: [
      { beat: 0, midi: N.C5, dur: 0.85, vel: 0.92 },
      { beat: 1, midi: N.C5, dur: 0.85, vel: 0.88 },
      { beat: 2, midi: N.Bb4, dur: 0.85, vel: 0.86 },
      { beat: 3, midi: N.G4, dur: 0.85, vel: 0.82 },
    ],
  },
  {
    bass: [N.F2, N.D2, N.G2, N.C3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.8, vel: 0.76 },
      { beat: 2, chord: 'Gm9', dur: 0.85, vel: 0.58 },
      { beat: 3, chord: 'C13', dur: 0.85, vel: 0.62 },
    ],
    melody: [
      { beat: 0, midi: N.A4, dur: 2.8, vel: 0.90 },
    ],
  },

  // === VERSE (Bars 25-32): "Bells on bobtail ring..." ===
  {
    bass: [N.F2, N.A2, N.C3, N.A2],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.6, vel: 0.74 },
      { beat: 2.64, chord: 'F69', dur: 1.1, vel: 0.56 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 0.85, vel: 0.78 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.90 },
      { beat: 2, midi: N.G4, dur: 0.85, vel: 0.84 },
      { beat: 3, midi: N.F4, dur: 0.85, vel: 0.82 },
    ],
  },
  {
    bass: [N.D2, N.F2, N.A2, N.D3],
    comp: [
      { beat: 0, chord: 'Dm9', dur: 1.8, vel: 0.74 },
      { beat: 2.64, chord: 'Dm9', dur: 1.1, vel: 0.58 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 2.8, vel: 0.82 },
    ],
  },
  {
    bass: [N.F2, N.A2, N.C3, N.Eb3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.6, vel: 0.74 },
      { beat: 2.64, chord: 'F7', dur: 1.1, vel: 0.64 },
    ],
    melody: [
      { beat: 0, midi: N.C4, dur: 0.85, vel: 0.78 },
      { beat: 1, midi: N.A4, dur: 0.85, vel: 0.90 },
      { beat: 2, midi: N.G4, dur: 0.85, vel: 0.84 },
      { beat: 3, midi: N.F4, dur: 0.85, vel: 0.82 },
    ],
  },
  {
    bass: [N.Bb2, N.D3, N.F3, N.B2],
    comp: [
      { beat: 0, chord: 'Bbmaj7', dur: 1.8, vel: 0.78 },
      { beat: 2.64, chord: 'Bdim7', dur: 1.1, vel: 0.66 },
    ],
    melody: [
      { beat: 0, midi: N.D4, dur: 2.8, vel: 0.84 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.D3, N.F3],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.76 },
      { beat: 2.64, chord: 'Gm7', dur: 1.1, vel: 0.64 },
    ],
    melody: [
      { beat: 0, midi: N.D4, dur: 0.85, vel: 0.80 },
      { beat: 1, midi: N.Bb4, dur: 0.85, vel: 0.92 },
      { beat: 2, midi: N.A4, dur: 0.85, vel: 0.88 },
      { beat: 3, midi: N.G4, dur: 0.85, vel: 0.84 },
    ],
  },
  {
    bass: [N.C3, N.E2, N.G2, N.Bb2],
    comp: [
      { beat: 0, chord: 'C9', dur: 1.5, vel: 0.78 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.76 },
    ],
    melody: [
      { beat: 0, midi: N.C5, dur: 0.85, vel: 0.92 },
      { beat: 1, midi: N.C5, dur: 0.85, vel: 0.88 },
      { beat: 2, midi: N.C5, dur: 0.85, vel: 0.92 },
      { beat: 3, midi: N.C5, dur: 0.85, vel: 0.90 },
    ],
  },
  {
    bass: [N.G2, N.Bb2, N.C3, N.E2],
    comp: [
      { beat: 0, chord: 'Gm9', dur: 1.6, vel: 0.78 },
      { beat: 2, chord: 'C13', dur: 1.6, vel: 0.80 },
    ],
    melody: [
      { beat: 0, midi: N.D5, dur: 0.85, vel: 0.96 },
      { beat: 1, midi: N.C5, dur: 0.85, vel: 0.90 },
      { beat: 2, midi: N.Bb4, dur: 0.85, vel: 0.88 },
      { beat: 3, midi: N.G4, dur: 0.85, vel: 0.84 },
    ],
  },
  {
    bass: [N.F2, N.D2, N.G2, N.C3],
    comp: [
      { beat: 0, chord: 'Fmaj9', dur: 1.6, vel: 0.80 },
      { beat: 2, chord: 'Gm9', dur: 0.9, vel: 0.68 },
      { beat: 3, chord: 'C7b9', dur: 0.9, vel: 0.72 },
    ],
    melody: [
      { beat: 0, midi: N.F4, dur: 1.8, vel: 0.92 },
      { beat: 2, midi: N.C5, dur: 1.6, vel: 0.88 },
    ],
  },
];

const TAP_JAZZ_NOTES = [N.F5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.A6];

const BPM = 114;
const BEAT_SEC = 60 / BPM;
const LOOKAHEAD_MS = 35;
const SCHEDULE_AHEAD_SEC = 0.22;

class ChristmasJazzMusicBox {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Persistent shared instrument buses (eliminates per-note filter/panner allocation)
  private melodyBus: GainNode | null = null;
  private compBus: GainNode | null = null;
  private bassBus: GainNode | null = null;
  private brushBus: GainNode | null = null;
  private chimeBus: GainNode | null = null;

  // Pre-baked PeriodicWaves for warm single-oscillator timbre
  private rhodesMelodyWave: PeriodicWave | null = null;
  private rhodesCompWave: PeriodicWave | null = null;
  private uprightBassWave: PeriodicWave | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isMusicPlaying = false;
  private schedulerId: number | null = null;
  private nextBeatTime = 0;
  private barIndex = 0;
  private beatInBar = 0;
  private introDone = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      // Desktop Chrome defaults to tiny 'interactive' latency (~2.6ms), which easily underruns
      // alongside 60fps WebGL postprocessing. 'playback' provides a smooth, glitch-free buffer.
      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch {
        ctx = new AudioCtx();
      }
      this.ctx = ctx;

      // Gentle master limiter/compressor
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.0, ctx.currentTime);
      compressor.attack.setValueAtTime(0.01, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.92, ctx.currentTime);

      compressor.connect(master);
      master.connect(ctx.destination);

      // Ultra-lightweight warm stereo cross-feedback room ambience (zero FFT CPU cost!)
      const ambientSend = ctx.createGain();
      ambientSend.gain.setValueAtTime(1.0, ctx.currentTime);

      const delayL = ctx.createDelay(0.5);
      const delayR = ctx.createDelay(0.5);
      delayL.delayTime.setValueAtTime(0.165, ctx.currentTime);
      delayR.delayTime.setValueAtTime(0.245, ctx.currentTime);

      const dampL = ctx.createBiquadFilter();
      dampL.type = 'lowpass';
      dampL.frequency.setValueAtTime(1750, ctx.currentTime);

      const dampR = ctx.createBiquadFilter();
      dampR.type = 'lowpass';
      dampR.frequency.setValueAtTime(1650, ctx.currentTime);

      const fbLtoR = ctx.createGain();
      const fbRtoL = ctx.createGain();
      fbLtoR.gain.setValueAtTime(0.32, ctx.currentTime);
      fbRtoL.gain.setValueAtTime(0.32, ctx.currentTime);

      const panL = this.createPanner(ctx, -0.65);
      const panR = this.createPanner(ctx, 0.65);

      const ambientReturn = ctx.createGain();
      ambientReturn.gain.setValueAtTime(0.24, ctx.currentTime);

      ambientSend.connect(delayL);
      ambientSend.connect(delayR);
      delayL.connect(dampL);
      delayR.connect(dampR);
      dampL.connect(fbLtoR);
      fbLtoR.connect(delayR);
      dampR.connect(fbRtoL);
      fbRtoL.connect(delayL);

      dampL.connect(panL);
      dampR.connect(panR);
      panL.connect(ambientReturn);
      panR.connect(ambientReturn);
      ambientReturn.connect(compressor);

      // Helper to build a persistent filtered + panned instrument bus
      const makeBus = (cutoffHz: number, pan: number, wetAmount: number, highpassHz = 0): GainNode => {
        const input = ctx.createGain();
        let node: AudioNode = input;

        if (highpassHz > 0) {
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(highpassHz, ctx.currentTime);
          node.connect(hp);
          node = hp;
        }

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(cutoffHz, ctx.currentTime);
        lp.Q.setValueAtTime(0.7, ctx.currentTime);
        node.connect(lp);

        const panner = this.createPanner(ctx, pan);
        lp.connect(panner);
        panner.connect(compressor);

        if (wetAmount > 0) {
          const send = ctx.createGain();
          send.gain.setValueAtTime(wetAmount, ctx.currentTime);
          panner.connect(send);
          send.connect(ambientSend);
        }
        return input;
      };

      this.melodyBus = makeBus(2400, 0.16, 0.42);
      this.compBus = makeBus(1350, -0.18, 0.30);
      this.bassBus = makeBus(360, -0.06, 0.08);
      this.brushBus = makeBus(7200, 0.24, 0.16, 4400);
      this.chimeBus = makeBus(4200, 0.0, 0.55);

      // Bake warm PeriodicWaves once (fundamental + soft harmonic overtones in 1 oscillator)
      this.rhodesMelodyWave = ctx.createPeriodicWave(
        new Float32Array([0, 0, 0, 0, 0, 0]),
        new Float32Array([0, 1.0, 0.22, 0.09, 0.03, 0.015])
      );
      this.rhodesCompWave = ctx.createPeriodicWave(
        new Float32Array([0, 0, 0, 0, 0]),
        new Float32Array([0, 1.0, 0.16, 0.05, 0.015])
      );
      this.uprightBassWave = ctx.createPeriodicWave(
        new Float32Array([0, 0, 0, 0, 0]),
        new Float32Array([0, 1.0, 0.34, 0.12, 0.04])
      );

      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.masterGain = master;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private createPanner(ctx: AudioContext, pan: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan, ctx.currentTime);
      return p;
    }
    return ctx.createGain();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playRhodesVoice(
    midi: number,
    startTime: number,
    durSec: number,
    velocity: number,
    isMelody: boolean
  ) {
    const ctx = this.ctx;
    const bus = isMelody ? this.melodyBus : this.compBus;
    const wave = isMelody ? this.rhodesMelodyWave : this.rhodesCompWave;
    if (!ctx || !bus || !wave) return;

    const t0 = Math.max(ctx.currentTime + 0.004, startTime);
    const vol = (isMelody ? 0.13 : 0.058) * velocity;
    const decay = Math.max(0.38, Math.min(2.1, durSec * 1.08 + 0.28));

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.setValueAtTime(midiToFreq(midi), t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, vol * 0.4),
      t0 + Math.min(0.28, decay * 0.45)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

    osc.connect(gain);
    gain.connect(bus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(t0);
    osc.stop(t0 + decay + 0.03);
  }

  private playUprightBass(midi: number, startTime: number, durSec: number, velocity: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bassBus || !this.uprightBassWave) return;

    const t0 = Math.max(ctx.currentTime + 0.004, startTime);
    const vol = 0.17 * velocity;
    const decay = Math.min(0.65, durSec * 0.9);

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.uprightBassWave);
    osc.frequency.setValueAtTime(midiToFreq(midi), t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

    osc.connect(gain);
    gain.connect(this.bassBus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(t0);
    osc.stop(t0 + decay + 0.03);
  }

  private playBrushHit(startTime: number, accent: 'ride' | 'skip' | 'chick') {
    const ctx = this.ctx;
    if (!ctx || !this.brushBus || !this.noiseBuffer) return;

    const t0 = Math.max(ctx.currentTime + 0.004, startTime);
    const peak = accent === 'ride' ? 0.016 : accent === 'chick' ? 0.014 : 0.009;
    const dur = accent === 'ride' ? 0.11 : accent === 'chick' ? 0.045 : 0.07;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(gain);
    gain.connect(this.brushBus);

    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };

    src.start(t0, Math.random() * 0.08, dur + 0.02);
  }

  private playBellChime(midi: number, startTime: number, volume = 0.085, decay = 1.25) {
    const ctx = this.ctx;
    if (!ctx || !this.chimeBus || !this.rhodesMelodyWave) return;

    const t0 = Math.max(ctx.currentTime + 0.004, startTime);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.rhodesMelodyWave);
    osc.frequency.setValueAtTime(midiToFreq(midi), t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

    osc.connect(gain);
    gain.connect(this.chimeBus);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(t0);
    osc.stop(t0 + decay + 0.03);
  }

  /**
   * Schedules a single beat (beatInBar: 0..3) so AudioNode creation is evenly spread out
   */
  private scheduleBeat(bar: JazzBar, beat: number, beatStart: number) {
    // 1. Walking Upright Bass
    const bassVel = beat === 0 ? 0.94 : beat === 2 ? 0.86 : 0.78;
    this.playUprightBass(bar.bass[beat], beatStart, BEAT_SEC * 0.94, bassVel);

    // 2. Rolled Jazz Piano Comping Chords occurring in [beat, beat + 1)
    for (const hit of bar.comp) {
      if (hit.beat >= beat && hit.beat < beat + 1) {
        const offsetSec = (hit.beat - beat) * BEAT_SEC;
        const notes = CHORDS[hit.chord];
        const vel = hit.vel ?? 0.72;
        notes.forEach((midi, idx) => {
          this.playRhodesVoice(
            midi,
            beatStart + offsetSec + idx * 0.013,
            hit.dur * BEAT_SEC,
            vel,
            false
          );
        });
      }
    }

    // 3. Right-Hand Melody Notes occurring in [beat, beat + 1)
    for (const note of bar.melody) {
      if (note.beat >= beat && note.beat < beat + 1) {
        const offsetSec = (note.beat - beat) * BEAT_SEC;
        this.playRhodesVoice(
          note.midi,
          beatStart + offsetSec,
          note.dur * BEAT_SEC,
          note.vel ?? 0.86,
          true
        );
      }
    }

    // 4. Soft Swing Brush Ride & Hi-Hat Chick
    this.playBrushHit(beatStart, 'ride');
    if (beat === 1 || beat === 3) {
      this.playBrushHit(beatStart, 'chick');
      this.playBrushHit(beatStart + 0.64 * BEAT_SEC, 'skip');
    }
  }

  private tickScheduler = () => {
    if (!this.isMusicPlaying || !this.ctx) return;

    // Wait until AudioContext is actually running
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;

    // Drift recovery guard: if tab was backgrounded or stalled, never dump missed beats at once!
    if (this.nextBeatTime < now - 0.35) {
      this.nextBeatTime = now + 0.05;
    }

    // Cap to max 2 beats per tick for guaranteed smooth CPU budget
    let scheduled = 0;
    while (this.nextBeatTime < now + SCHEDULE_AHEAD_SEC && scheduled < 2) {
      const bar = !this.introDone
        ? INTRO_BARS[this.barIndex]
        : MAIN_LOOP_BARS[this.barIndex];

      this.scheduleBeat(bar, this.beatInBar, this.nextBeatTime);
      this.nextBeatTime += BEAT_SEC;
      this.beatInBar += 1;
      scheduled += 1;

      if (this.beatInBar >= 4) {
        this.beatInBar = 0;
        this.barIndex += 1;
        if (!this.introDone && this.barIndex >= INTRO_BARS.length) {
          this.introDone = true;
          this.barIndex = 0;
        } else if (this.introDone && this.barIndex >= MAIN_LOOP_BARS.length) {
          this.barIndex = 0;
        }
      }
    }
  };

  public playTapChime(special = false) {
    if (!this.isMusicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    if (special) {
      const chord = [N.F5, N.A5, N.C6, N.E6, N.G6, N.A6];
      chord.forEach((midi, idx) => {
        this.playBellChime(midi, now + idx * 0.055, 0.08, 1.4);
      });
    } else {
      const midi = TAP_JAZZ_NOTES[Math.floor(Math.random() * TAP_JAZZ_NOTES.length)];
      this.playBellChime(midi, now, 0.072, 1.05);
    }
  }

  public setPlaying(enabled: boolean) {
    this.isMusicPlaying = enabled;

    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }

    if (enabled) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const startPlayback = () => {
        if (!this.isMusicPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (this.masterGain) {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setValueAtTime(0.0001, now);
          this.masterGain.gain.linearRampToValueAtTime(0.92, now + 0.12);
        }
        this.introDone = false;
        this.barIndex = 0;
        this.beatInBar = 0;
        this.nextBeatTime = now + 0.06;
        this.tickScheduler();
        if (this.schedulerId === null) {
          this.schedulerId = window.setInterval(this.tickScheduler, LOOKAHEAD_MS);
        }
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(startPlayback).catch(() => {});
      } else {
        startPlayback();
      }
    } else if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
    }
  }

  public dispose() {
    this.setPlaying(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.melodyBus = null;
      this.compBus = null;
      this.bassBus = null;
      this.brushBus = null;
      this.chimeBus = null;
      this.rhodesMelodyWave = null;
      this.rhodesCompWave = null;
      this.uprightBassWave = null;
      this.noiseBuffer = null;
    }
  }
}

export const musicBox = new ChristmasJazzMusicBox();
