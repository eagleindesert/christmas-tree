// Jazz Piano Trio Synthesizer for "Jingle Bells" (Swing Arrangement in F Major)
// Pure Web Audio API (no external audio assets):
// - Warm Rhodes-style Jazz Electric Piano (7th/9th/13th rolled voicings + expressive melody)
// - Plucked Acoustic Upright Walking Bass
// - Soft Brushed Swing Ride & Hi-Hat Groove
// - Generated Stereo Jazz-Club Hall Reverb + Glue Compressor
// - Precision Web Audio lookahead scheduling for rock-solid swing timing on Mobile Chrome

// MIDI note number -> frequency (Hz)
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Note constants (F Major Jazz Palette)
const N = {
  D2: 38, Eb2: 39, E2: 40, F2: 41, Fs2: 42, G2: 43, Ab2: 44, A2: 45, Bb2: 46, B2: 47,
  C3: 48, Db3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, G3: 55, Ab3: 56, A3: 57, Bb3: 58, B3: 59,
  C4: 60, Db4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, G4: 67, Ab4: 68, A4: 69, Bb4: 70, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81, Bb5: 82,
  C6: 84, D6: 86, E6: 88, F6: 89, G6: 91, A6: 93,
} as const;

// Lush 4-note Jazz Piano Voicings (shell + color tones, sitting warmly in mid-register)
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
  /** Beat offset within the 4-beat bar (0..3.99; swung offbeat = x.64) */
  beat: number;
  midi: number;
  /** Duration in beats */
  dur: number;
  /** Relative velocity 0..1 */
  vel?: number;
}

interface CompHit {
  beat: number;
  chord: ChordName;
  dur: number;
  vel?: number;
}

interface JazzBar {
  /** 4-beat walking upright bass line */
  bass: [number, number, number, number];
  /** Syncopated jazz piano comping chords */
  comp: CompHit[];
  /** Right-hand melody notes */
  melody: MelodyNote[];
}

// 36-bar Jazz Swing Arrangement: 4-bar cozy intro + 16-bar Chorus + 16-bar Verse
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
  // 1: Jin-gle bells,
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
  // 2: jin-gle bells,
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
  // 3: jin-gle all the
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
  // 4: way!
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
  // 5: Oh, what fun it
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
  // 6: is to ride in a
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
  // 7: one-horse o-pen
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
  // 8: sleigh, hey!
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
  // 9: Jin-gle bells,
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
  // 10: jin-gle bells,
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
  // 11: jin-gle all the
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
  // 12: way!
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
  // 13: Oh, what fun it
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
  // 14: is to ride in a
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
  // 15: one-horse o-pen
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
  // 16: sleigh! (ii-V turnaround into Verse)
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
  // 17: Dash-ing through the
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
  // 18: snow, in a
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
  // 19: one-horse o-pen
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
  // 20: sleigh,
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
  // 21: O'er the fields we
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
  // 22: go,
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
  // 23: laugh-ing all the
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
  // 24: way!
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
  // 25: Bells on bob-tail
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
  // 26: ring,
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
  // 27: mak-ing spir-its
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
  // 28: bright,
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
  // 29: what fun it is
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
  // 30: to ride and sing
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
  // 31: a sleigh-ing song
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
  // 32: to-night! Oh! (smooth turnaround back to Chorus)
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

// F Major 9 sparkling celesta/vibraphone scale for ornament & star taps
const TAP_JAZZ_NOTES = [
  N.F5, N.G5, N.A5, N.C6, N.D6, N.E6, N.G6, N.A6,
];

const BPM = 114;
const BEAT_SEC = 60 / BPM;
const BAR_SEC = BEAT_SEC * 4;
const LOOKAHEAD_MS = 30;
const SCHEDULE_AHEAD_SEC = 0.16;

class ChristmasJazzMusicBox {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private isMusicPlaying = false;
  private schedulerId: number | null = null;
  private nextBarTime = 0;
  private barIndex = 0;
  private introDone = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master bus with gentle glue compression
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.2, ctx.currentTime);
      compressor.attack.setValueAtTime(0.008, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.92, ctx.currentTime);

      const dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(1.0, ctx.currentTime);

      // Warm stereo jazz-club hall convolution reverb
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createWarmReverbIR(ctx, 1.75, 2.8);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.setValueAtTime(2600, ctx.currentTime);

      const reverbReturn = ctx.createGain();
      reverbReturn.gain.setValueAtTime(0.38, ctx.currentTime);

      const reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);

      dryBus.connect(compressor);
      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(reverbReturn);
      reverbReturn.connect(compressor);

      compressor.connect(master);
      master.connect(ctx.destination);

      this.masterGain = master;
      this.dryBus = dryBus;
      this.reverbSend = reverbSend;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private createWarmReverbIR(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft pre-delay fade-in + warm exponential tail
        const fadeIn = Math.min(1, i / (sampleRate * 0.015));
        const env = fadeIn * Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Simple 1-pole lowpass damping for cozy wooden room warmth
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env;
      }
    }
    return buffer;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Warm Rhodes-style Jazz Electric Piano voice:
   * Fundamental sine + gentle 2nd harmonic + soft bell tine attack through warm LPF
   */
  private playRhodesNote(
    midi: number,
    startTime: number,
    durSec: number,
    velocity: number,
    pan = 0,
    isMelody = false
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const freq = midiToFreq(midi);
    const vol = (isMelody ? 0.135 : 0.068) * velocity;
    const decayTime = Math.max(0.45, Math.min(2.6, durSec * 1.15 + 0.35));

    // Voice filter (warm Rhodes bell-to-velvet sweep)
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.setValueAtTime(0.8, startTime);
    const brightCutoff = isMelody ? 3400 : 2100;
    const warmCutoff = isMelody ? 1150 : 780;
    lpf.frequency.setValueAtTime(brightCutoff, startTime);
    lpf.frequency.exponentialRampToValueAtTime(warmCutoff, startTime + Math.min(0.45, decayTime));

    // Main amp envelope
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, startTime);
    voiceGain.gain.linearRampToValueAtTime(vol, startTime + 0.014);
    voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.42), startTime + Math.min(0.35, decayTime * 0.5));
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decayTime);

    // Subtle stereo placement
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, startTime);

    // 1. Warm fundamental body
    const oscFund = ctx.createOscillator();
    oscFund.type = 'sine';
    oscFund.frequency.setValueAtTime(freq, startTime);

    // 2. Soft 2nd harmonic warmth (slight detune for Rhodes chorus shimmer)
    const oscWarm = ctx.createOscillator();
    const warmGain = ctx.createGain();
    oscWarm.type = 'triangle';
    oscWarm.frequency.setValueAtTime(freq * 2, startTime);
    oscWarm.detune.setValueAtTime(isMelody ? 2.5 : -2.0, startTime);
    warmGain.gain.setValueAtTime(isMelody ? 0.18 : 0.12, startTime);
    warmGain.gain.exponentialRampToValueAtTime(0.01, startTime + Math.min(0.55, decayTime));

    // 3. Delicate Rhodes tine attack kiss (3x harmonic, fast decay)
    const oscTine = ctx.createOscillator();
    const tineGain = ctx.createGain();
    oscTine.type = 'sine';
    oscTine.frequency.setValueAtTime(freq * 3, startTime);
    tineGain.gain.setValueAtTime(isMelody ? 0.16 : 0.07, startTime);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);

    oscFund.connect(lpf);
    oscWarm.connect(warmGain);
    warmGain.connect(lpf);
    oscTine.connect(tineGain);
    tineGain.connect(lpf);

    lpf.connect(voiceGain);
    voiceGain.connect(panner);

    panner.connect(this.dryBus);

    const revTap = ctx.createGain();
    revTap.gain.setValueAtTime(isMelody ? 0.55 : 0.36, startTime);
    panner.connect(revTap);
    revTap.connect(this.reverbSend);

    const stopAt = startTime + decayTime + 0.06;
    oscFund.start(startTime);
    oscWarm.start(startTime);
    oscTine.start(startTime);
    oscFund.stop(stopAt);
    oscWarm.stop(stopAt);
    oscTine.stop(startTime + 0.14);
  }

  /**
   * Plucked acoustic upright bass (woody low-mid clarity for headphones & mobile speakers)
   */
  private playUprightBass(midi: number, startTime: number, durSec: number, velocity = 0.85) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const freq = midiToFreq(midi);
    const vol = 0.165 * velocity;
    const decay = Math.min(0.75, durSec * 0.92);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(freq, startTime);

    const oscWood = ctx.createOscillator();
    const woodGain = ctx.createGain();
    oscWood.type = 'triangle';
    oscWood.frequency.setValueAtTime(freq * 2, startTime);
    woodGain.gain.setValueAtTime(0.26, startTime);
    woodGain.gain.exponentialRampToValueAtTime(0.02, startTime + 0.18);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(520, startTime);
    lpf.frequency.exponentialRampToValueAtTime(210, startTime + decay);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(-0.08, startTime);

    oscSub.connect(lpf);
    oscWood.connect(woodGain);
    woodGain.connect(lpf);
    lpf.connect(gain);
    gain.connect(panner);
    panner.connect(this.dryBus);

    const revTap = ctx.createGain();
    revTap.gain.setValueAtTime(0.12, startTime);
    panner.connect(revTap);
    revTap.connect(this.reverbSend);

    const stopAt = startTime + decay + 0.04;
    oscSub.start(startTime);
    oscWood.start(startTime);
    oscSub.stop(stopAt);
    oscWood.stop(stopAt);
  }

  /**
   * Whisper-soft jazz brush swing ride / hi-hat chick
   */
  private playBrushHit(startTime: number, accent: 'ride' | 'skip' | 'chick') {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.reverbSend || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(accent === 'chick' ? 5200 : 4200, startTime);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(accent === 'chick' ? 7600 : 6200, startTime);
    bp.Q.setValueAtTime(accent === 'chick' ? 1.8 : 1.1, startTime);

    const gain = ctx.createGain();
    const peak = accent === 'ride' ? 0.017 : accent === 'chick' ? 0.014 : 0.010;
    const dur = accent === 'ride' ? 0.14 : accent === 'chick' ? 0.055 : 0.085;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(accent === 'chick' ? -0.25 : 0.28, startTime);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(panner);
    panner.connect(this.dryBus);

    const revTap = ctx.createGain();
    revTap.gain.setValueAtTime(0.24, startTime);
    panner.connect(revTap);
    revTap.connect(this.reverbSend);

    src.start(startTime, Math.random() * 0.25, dur + 0.03);
  }

  /**
   * Sparkling jazz vibraphone/celesta chime for tree & star tap interactions
   */
  private playBellChime(midi: number, startTime: number, volume = 0.09, decay = 1.45) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.reverbSend) return;

    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 4, startTime);

    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    g2.gain.setValueAtTime(0.0001, startTime);
    g2.gain.linearRampToValueAtTime(volume * 0.22, startTime + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, startTime + decay * 0.35);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() - 0.5) * 0.45, startTime);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(panner);
    g2.connect(panner);

    panner.connect(this.dryBus);
    const revTap = ctx.createGain();
    revTap.gain.setValueAtTime(0.65, startTime);
    panner.connect(revTap);
    revTap.connect(this.reverbSend);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + decay + 0.05);
    osc2.stop(startTime + decay * 0.4);
  }

  private scheduleBar(bar: JazzBar, barStart: number) {
    // 1. Walking Upright Bass (beats 0, 1, 2, 3 with subtle human timing)
    for (let b = 0; b < 4; b++) {
      const jitter = (Math.random() - 0.5) * 0.008;
      const vel = b === 0 ? 0.94 : b === 2 ? 0.86 : 0.78;
      this.playUprightBass(bar.bass[b], barStart + b * BEAT_SEC + jitter, BEAT_SEC * 0.95, vel);
    }

    // 2. Rolled Jazz Piano Comping Chords (warm left-center placement)
    for (const hit of bar.comp) {
      const notes = CHORDS[hit.chord];
      const baseTime = barStart + hit.beat * BEAT_SEC;
      const vel = hit.vel ?? 0.72;
      notes.forEach((midi, idx) => {
        // Gentle pianist finger roll (14ms per voice)
        const rollOffset = idx * 0.014 + (Math.random() - 0.5) * 0.004;
        const pan = -0.22 + idx * 0.06;
        this.playRhodesNote(midi, baseTime + rollOffset, hit.dur * BEAT_SEC, vel, pan, false);
      });
    }

    // 3. Expressive Right-Hand Jazz Melody (slightly right of center)
    for (const note of bar.melody) {
      const jitter = (Math.random() - 0.5) * 0.007;
      const t = barStart + note.beat * BEAT_SEC + jitter;
      const vel = note.vel ?? 0.86;
      this.playRhodesNote(note.midi, t, note.dur * BEAT_SEC, vel, 0.16, true);
    }

    // 4. Soft Brushed Swing Ride + Hi-Hat Chick on 2 & 4
    this.playBrushHit(barStart + 0 * BEAT_SEC, 'ride');
    this.playBrushHit(barStart + 1 * BEAT_SEC, 'ride');
    this.playBrushHit(barStart + 1 * BEAT_SEC, 'chick');
    this.playBrushHit(barStart + 1.64 * BEAT_SEC, 'skip');
    this.playBrushHit(barStart + 2 * BEAT_SEC, 'ride');
    this.playBrushHit(barStart + 3 * BEAT_SEC, 'ride');
    this.playBrushHit(barStart + 3 * BEAT_SEC, 'chick');
    this.playBrushHit(barStart + 3.64 * BEAT_SEC, 'skip');
  }

  private tickScheduler = () => {
    if (!this.isMusicPlaying || !this.ctx) return;

    while (this.nextBarTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      const bar = !this.introDone
        ? INTRO_BARS[this.barIndex]
        : MAIN_LOOP_BARS[this.barIndex];

      this.scheduleBar(bar, this.nextBarTime);
      this.nextBarTime += BAR_SEC;
      this.barIndex += 1;

      if (!this.introDone && this.barIndex >= INTRO_BARS.length) {
        this.introDone = true;
        this.barIndex = 0;
      } else if (this.introDone && this.barIndex >= MAIN_LOOP_BARS.length) {
        this.barIndex = 0;
      }
    }
  };

  public playTapChime(special = false) {
    if (!this.isMusicPlaying) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    if (special) {
      // Sparkling Fmaj9 jazz harp glissando for tapping the star
      const chord = [N.F5, N.A5, N.C6, N.E6, N.G6, N.A6];
      chord.forEach((midi, idx) => {
        this.playBellChime(midi, now + idx * 0.055, 0.085, 1.6);
      });
    } else {
      const midi = TAP_JAZZ_NOTES[Math.floor(Math.random() * TAP_JAZZ_NOTES.length)];
      this.playBellChime(midi, now, 0.075, 1.15);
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

      if (this.masterGain) {
        const now = ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0.0001, now);
        this.masterGain.gain.linearRampToValueAtTime(0.92, now + 0.12);
      }

      this.introDone = false;
      this.barIndex = 0;
      this.nextBarTime = ctx.currentTime + 0.06;
      this.tickScheduler();
      this.schedulerId = window.setInterval(this.tickScheduler, LOOKAHEAD_MS);
    } else if (this.ctx && this.masterGain) {
      // Smooth short fade-out so stopping never clicks
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
    }
  }

  public dispose() {
    this.setPlaying(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.dryBus = null;
      this.reverbSend = null;
      this.noiseBuffer = null;
    }
  }
}

export const musicBox = new ChristmasJazzMusicBox();
