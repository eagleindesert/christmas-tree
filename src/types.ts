export type ThemeId = 'classic' | 'aurora' | 'rose' | 'festival';

export type TreeRenderMode = 'hybrid' | 'particles';

export type SnowLevel = 'normal' | 'heavy' | 'off';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  swatchGradient: string;
  accentHex: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  pineDeep: string;
  pineMid: string;
  pineFrost: string;
  pineEmissive: string;
  foliagePrimary: string;
  foliageSecondary: string;
  ribbonColor: string;
  garlandMetal: string;
  garlandEmissive: string;
  bowColor: string;
  skirtColor: string;
  starColor: string;
  starGlow: string;
  ornamentColors: string[];
  bulbColors: string[];
  pointLightColor: string;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  classic: {
    id: 'classic',
    name: '클래식 골드',
    swatchGradient: 'radial-gradient(circle at 30% 30%, #fef08a, #f59e0b 58%, #991b1b 100%)',
    accentHex: '#fbbf24',
    skyTop: '#030712',
    skyBottom: '#0d1c36',
    fogColor: '#071224',
    pineDeep: '#092618',
    pineMid: '#134e31',
    pineFrost: '#cde4f5',
    pineEmissive: '#04140b',
    foliagePrimary: '#ffd770',
    foliageSecondary: '#34d399',
    ribbonColor: '#ffd466',
    garlandMetal: '#f6c754',
    garlandEmissive: '#9a5b13',
    bowColor: '#be123c',
    skirtColor: '#7f1d1d',
    starColor: '#fff0a8',
    starGlow: '#ffb02e',
    ornamentColors: ['#dc2626', '#f59e0b', '#fef3c7', '#b91c1c', '#fbbf24'],
    bulbColors: ['#ffe49e', '#ffba42', '#fff7dc', '#ff6b6b', '#ffd166'],
    pointLightColor: '#ffbe55',
  },
  aurora: {
    id: 'aurora',
    name: '오로라 나이트',
    swatchGradient: 'radial-gradient(circle at 30% 30%, #a5f3fc, #38bdf8 52%, #7c3aed 100%)',
    accentHex: '#38bdf8',
    skyTop: '#020617',
    skyBottom: '#0c2440',
    fogColor: '#061529',
    pineDeep: '#07222b',
    pineMid: '#0f4c5c',
    pineFrost: '#dbeafe',
    pineEmissive: '#031620',
    foliagePrimary: '#5eead4',
    foliageSecondary: '#38bdf8',
    ribbonColor: '#c084fc',
    garlandMetal: '#cbd5e1',
    garlandEmissive: '#3b82f6',
    bowColor: '#6d28d9',
    skirtColor: '#1e1b4b',
    starColor: '#e0f2fe',
    starGlow: '#38bdf8',
    ornamentColors: ['#38bdf8', '#c084fc', '#2dd4bf', '#f8fafc', '#818cf8'],
    bulbColors: ['#67e8f9', '#a78bfa', '#5eead4', '#e0f2fe', '#c084fc'],
    pointLightColor: '#5eead4',
  },
  rose: {
    id: 'rose',
    name: '샴페인 로즈',
    swatchGradient: 'radial-gradient(circle at 30% 30%, #fff1f2, #f472b6 55%, #9d174d 100%)',
    accentHex: '#f472b6',
    skyTop: '#0d0617',
    skyBottom: '#261233',
    fogColor: '#160b21',
    pineDeep: '#192a2e',
    pineMid: '#2d4c52',
    pineFrost: '#fce7f3',
    pineEmissive: '#10151b',
    foliagePrimary: '#fbcfe8',
    foliageSecondary: '#fde68a',
    ribbonColor: '#f9a8d4',
    garlandMetal: '#f5cbd6',
    garlandEmissive: '#be4b7c',
    bowColor: '#db2777',
    skirtColor: '#4c1d3d',
    starColor: '#fff1f2',
    starGlow: '#f472b6',
    ornamentColors: ['#f472b6', '#fda4af', '#fef3c7', '#ffffff', '#e879f9'],
    bulbColors: ['#fbcfe8', '#fde68a', '#fff1f2', '#f472b6', '#fed7aa'],
    pointLightColor: '#fda4af',
  },
  festival: {
    id: 'festival',
    name: '페스티벌',
    swatchGradient: 'radial-gradient(circle at 30% 30%, #fde047, #4ade80 48%, #ec4899 100%)',
    accentHex: '#4ade80',
    skyTop: '#04091a',
    skyBottom: '#112247',
    fogColor: '#081329',
    pineDeep: '#0a2b19',
    pineMid: '#155432',
    pineFrost: '#e2f1ff',
    pineEmissive: '#05190d',
    foliagePrimary: '#ff595e',
    foliageSecondary: '#ffca3a',
    ribbonColor: '#ffe066',
    garlandMetal: '#fbbf24',
    garlandEmissive: '#d97706',
    bowColor: '#e11d48',
    skirtColor: '#881337',
    starColor: '#ffef85',
    starGlow: '#ff924c',
    ornamentColors: ['#ff595e', '#ffca3a', '#22c55e', '#38bdf8', '#d946ef'],
    bulbColors: ['#ff4d6d', '#ffd60a', '#2ec4b6', '#3a86ff', '#ff9f1c'],
    pointLightColor: '#ffd166',
  },
};
