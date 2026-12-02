export const skyVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const skyFragmentShader = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyBottom;
  uniform vec3 uAuroraColor;
  uniform vec3 uAuroraAccent;
  uniform float uTime;
  uniform float uAuroraStrength;

  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float horizonFactor = pow(1.0 - max(dir.y, 0.0), 2.35);

    vec3 col = mix(uSkyTop, uSkyBottom, horizonFactor);

    // Sweeping northern-lights aurora ribbons in upper night sky
    if (dir.y > 0.04) {
      float wave1 = sin(dir.x * 4.8 + dir.z * 3.2 + uTime * 0.34);
      float wave2 = cos(dir.x * 8.2 - dir.z * 5.6 - uTime * 0.24);
      float ribbonMask = smoothstep(0.08, 0.44, dir.y) * (1.0 - smoothstep(0.28, 0.86, dir.y));
      float curtain = smoothstep(0.15, 0.96, 0.5 + 0.5 * (wave1 * 0.62 + wave2 * 0.38));
      vec3 auroraCol = mix(uAuroraColor, uAuroraAccent, 0.5 + 0.5 * sin(dir.x * 3.0 - uTime * 0.2));
      col += auroraCol * ribbonMask * curtain * uAuroraStrength;
    }

    // Crisp twinkling starfield (two scale layers for depth)
    if (dir.y > -0.05) {
      vec2 uvFar = floor(dir.xz / (abs(dir.y) + 0.32) * 110.0);
      float s1 = hash(uvFar);
      if (s1 > 0.985) {
        float tw = 0.5 + 0.5 * sin(uTime * (1.8 + fract(s1 * 71.0) * 4.2) + s1 * 120.0);
        float fade = smoothstep(-0.02, 0.22, dir.y);
        vec3 starHue = mix(vec3(0.85, 0.93, 1.0), vec3(1.0, 0.92, 0.78), fract(s1 * 29.0));
        col += starHue * tw * fade * 0.85;
      }

      vec2 uvNear = floor(dir.xz / (abs(dir.y) + 0.42) * 58.0);
      float s2 = hash(uvNear + vec2(17.3, 41.9));
      if (s2 > 0.992) {
        float tw2 = 0.55 + 0.45 * sin(uTime * 3.1 + s2 * 85.0);
        col += vec3(1.0, 0.97, 0.88) * tw2 * smoothstep(0.05, 0.35, dir.y) * 1.05;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const foliageVertexShader = /* glsl */ `
  attribute float aRandom;
  attribute float aSize;
  attribute float aRole;       // 0.15 = emerald needle, 0.55 = frost tip, 0.95 = fairy diamond light
  attribute float aHeightNorm; // 0.0 bottom -> 1.0 top
  attribute float aAngle;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uParticleModeMix; // 0 = hybrid 3D, 1 = pure holographic particle tree
  uniform float uWaveProgress;    // -1 idle, 0..1.4 cascading star wave

  varying float vRandom;
  varying float vRole;
  varying float vHeightNorm;
  varying float vWaveBoost;
  varying float vTwinkle;

  void main() {
    vRandom = aRandom;
    vRole = aRole;
    vHeightNorm = aHeightNorm;

    vec3 pos = position;

    // Gentle organic winter breeze sway
    float swayAmp = 0.024 * (1.0 - aHeightNorm * 0.42) + uParticleModeMix * 0.024;
    pos.x += sin(uTime * 1.3 + pos.y * 1.65 + aRandom * 6.28) * swayAmp;
    pos.z += cos(uTime * 1.1 + pos.y * 1.45 + aRandom * 6.28) * swayAmp;

    // Ethereal holographic breathing in Pure Particle mode
    if (uParticleModeMix > 0.01) {
      pos.y += sin(uTime * 2.1 + aRandom * 14.0) * 0.026 * uParticleModeMix;
      float breath = 1.0 + 0.038 * sin(uTime * 1.55 + pos.y * 2.1) * uParticleModeMix;
      pos.xz *= breath;
    }

    // Star tap cascading wave from top (1.0) down to bottom (0.0)
    float waveDist = abs((1.0 - aHeightNorm) - uWaveProgress);
    float waveHit = (1.0 - smoothstep(0.0, 0.24, waveDist)) * step(-0.05, uWaveProgress);
    vWaveBoost = waveHit;
    pos.xz *= (1.0 + waveHit * 0.085);

    // Graceful helical shimmer wave + individual diamond sparkle
    float spiralWave = 0.5 + 0.5 * sin(aAngle * 2.0 - aHeightNorm * 11.0 + uTime * 2.4);
    float individual = 0.5 + 0.5 * sin(uTime * (2.4 + aRandom * 4.2) + aRandom * 48.0);
    vTwinkle = mix(0.42, 1.15, individual * (0.65 + 0.35 * spiralWave));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float modeSizeScale = mix(1.0, 1.38, uParticleModeMix);
    float waveSizeScale = 1.0 + waveHit * 0.9;
    float rawSize = aSize * modeSizeScale * waveSizeScale * uPixelRatio * (140.0 / max(-mvPosition.z, 1.3));
    gl_PointSize = clamp(rawSize, 1.5, 48.0 * uPixelRatio);
  }
`;

export const foliageFragmentShader = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uPineGlowColor;
  uniform float uParticleModeMix;
  uniform float uFestivalMix;

  varying float vRandom;
  varying float vRole;
  varying float vHeightNorm;
  varying float vWaveBoost;
  varying float vTwinkle;

  vec3 festivalPalette(float t) {
    float bucket = floor(fract(t) * 5.0);
    if (bucket < 1.0) return vec3(1.0, 0.28, 0.38);
    if (bucket < 2.0) return vec3(1.0, 0.85, 0.20);
    if (bucket < 3.0) return vec3(0.22, 0.94, 0.55);
    if (bucket < 4.0) return vec3(0.22, 0.72, 1.0);
    return vec3(0.96, 0.38, 0.90);
  }

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float core = exp(-dist * dist * 28.0);
    float halo = 1.0 - smoothstep(0.0, 0.5, dist);

    // Crisp 4-point diamond star glint on fairy lights
    float crossGlint = 0.0;
    if (vRole > 0.72) {
      float gx = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.8);
      float gy = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.8);
      crossGlint = (gx + gy) * 0.72;
    }

    vec3 col;
    float alpha;

    if (vRole < 0.35) {
      col = mix(uPineGlowColor, uSecondaryColor, 0.32 + 0.36 * vRandom);
      alpha = (core * 0.78 + halo * 0.34) * mix(0.46, 0.95, uParticleModeMix);
    } else if (vRole < 0.72) {
      col = mix(vec3(0.90, 0.96, 1.0), uPrimaryColor, 0.38);
      alpha = (core * 0.88 + halo * 0.42) * (0.55 + 0.45 * vTwinkle);
    } else {
      vec3 themedBulb = mix(uPrimaryColor, uSecondaryColor, step(0.55, fract(vRandom * 13.7)));
      vec3 multiBulb = festivalPalette(vRandom * 19.31);
      col = mix(themedBulb, multiBulb, uFestivalMix);
      col = mix(col, vec3(1.0, 0.99, 0.94), core * 0.62);
      alpha = (core * 1.15 + halo * 0.52 + crossGlint) * vTwinkle;
    }

    // Radiant golden-white pulse during Star Cascade Wave
    col = mix(col, vec3(1.0, 0.96, 0.80), vWaveBoost * 0.72);
    alpha *= 0.78 * (1.0 + vWaveBoost * 1.0);

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

export const ribbonVertexShader = /* glsl */ `
  attribute float aProgress;
  attribute float aOffset;
  attribute float aStrand;
  attribute float aScale;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uWaveProgress;

  varying float vAlpha;
  varying float vSparkle;

  void main() {
    float t = fract(aProgress + uTime * 0.052);
    float y = mix(-2.12, 3.16, t);

    float baseRadius = mix(2.14, 0.10, pow(t, 0.91));
    float turns = 4.6;
    float strandPhase = aStrand * 3.14159265;
    float angle = t * turns * 6.2831853 + strandPhase - uTime * 0.38;

    float radialJitter = (aOffset - 0.5) * 0.16 * (1.0 - t * 0.6);
    float yJitter = sin(aOffset * 31.4 + uTime * 2.2) * 0.05;

    vec3 pos = vec3(
      cos(angle) * (baseRadius + radialJitter),
      y + yJitter,
      sin(angle) * (baseRadius + radialJitter)
    );

    float waveDist = abs((1.0 - t) - uWaveProgress);
    float waveHit = (1.0 - smoothstep(0.0, 0.22, waveDist)) * step(-0.05, uWaveProgress);

    float edgeFade = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.91, 1.0, t));
    vSparkle = 0.6 + 0.45 * sin(uTime * 5.2 + aOffset * 54.0) + waveHit * 0.9;
    vAlpha = edgeFade * (0.76 + waveHit * 0.24);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float rawSize = aScale * (1.0 + waveHit * 0.75) * uPixelRatio * (122.0 / max(-mvPosition.z, 1.3));
    gl_PointSize = clamp(rawSize, 1.5, 36.0 * uPixelRatio);
  }
`;

export const ribbonFragmentShader = /* glsl */ `
  uniform vec3 uRibbonColor;

  varying float vAlpha;
  varying float vSparkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 26.0);
    float soft = 1.0 - smoothstep(0.0, 0.5, d);
    vec3 col = mix(uRibbonColor, vec3(1.0, 0.98, 0.92), core * 0.68);
    float alpha = (core * 0.78 + soft * 0.35) * vAlpha * vSparkle;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

export const bokehVertexShader = /* glsl */ `
  attribute float aSeed;
  attribute float aScale;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;

    // Gentle upward float of magical glowing bokeh orbs
    float cycleH = 9.0;
    float yWrapped = mod(pos.y + uTime * aSpeed, cycleH) - 2.6;
    pos.y = yWrapped;
    pos.x += sin(uTime * 0.48 + aSeed * 18.0) * 0.34;
    pos.z += cos(uTime * 0.42 + aSeed * 22.0) * 0.34;

    float fadeY = smoothstep(-2.5, -1.0, yWrapped) * (1.0 - smoothstep(4.4, 6.4, yWrapped));
    float pulse = 0.5 + 0.5 * sin(uTime * 1.6 + aSeed * 35.0);
    vAlpha = fadeY * (0.20 + 0.24 * pulse);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float rawSize = aScale * uPixelRatio * (175.0 / max(-mvPosition.z, 1.5));
    gl_PointSize = clamp(rawSize, 4.0, 56.0 * uPixelRatio);
  }
`;

export const bokehFragmentShader = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Optical camera lens bokeh disc with delicate glowing rim
    float disc = 1.0 - smoothstep(0.38, 0.5, d);
    float rim = smoothstep(0.28, 0.43, d) * (1.0 - smoothstep(0.42, 0.5, d));
    float intensity = disc * 0.48 + rim * 0.58;

    vec3 col = mix(uPrimaryColor, uSecondaryColor, smoothstep(0.3, 0.7, vSeed));
    col = mix(col, vec3(1.0, 0.97, 0.9), rim * 0.45);

    gl_FragColor = vec4(col, intensity * vAlpha * 0.76);
  }
`;

export const snowVertexShader = /* glsl */ `
  attribute float aSeed;
  attribute float aScale;
  attribute float aSpeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSnowDensity;

  varying float vAlpha;

  void main() {
    float visibility = smoothstep(aSeed - 0.08, aSeed + 0.08, uSnowDensity);

    vec3 pos = position;
    float fallHeight = 13.5;
    float yWrapped = mod(pos.y - uTime * aSpeed, fallHeight) - 3.2;
    pos.y = yWrapped;

    pos.x += sin(uTime * 0.62 + aSeed * 25.0 + yWrapped * 0.42) * 0.42;
    pos.z += cos(uTime * 0.54 + aSeed * 19.0 + yWrapped * 0.38) * 0.42;

    float heightFade = smoothstep(-3.1, -2.2, yWrapped) * (1.0 - smoothstep(8.0, 10.2, yWrapped));
    vAlpha = visibility * heightFade * (0.52 + 0.38 * sin(uTime * 2.1 + aSeed * 40.0));

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeBoost = mix(0.85, 1.2, uSnowDensity);
    float rawSize = aScale * sizeBoost * uPixelRatio * (98.0 / max(-mvPosition.z, 1.2));
    gl_PointSize = clamp(rawSize, 1.0, 22.0 * uPixelRatio) * step(0.01, visibility);
  }
`;

export const snowFragmentShader = /* glsl */ `
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    float flake = 1.0 - smoothstep(0.06, 0.5, d);
    gl_FragColor = vec4(vec3(0.94, 0.97, 1.0), flake * vAlpha);
  }
`;

export const groundVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;

  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const groundFragmentShader = /* glsl */ `
  uniform vec3 uGlowColor;
  uniform vec3 uAccentColor;
  uniform vec3 uFogColor;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
  }

  void main() {
    float r = length(vPos.xz);
    float edgeFade = 1.0 - smoothstep(2.2, 11.0, r);
    if (edgeFade <= 0.005) discard;

    vec3 coolSnow = mix(uFogColor * 1.1, vec3(0.56, 0.66, 0.80), 0.48);
    float warmPool = exp(-r * r * 0.19);
    vec3 snowCol = mix(coolSnow, uGlowColor * 0.48 + vec3(0.32, 0.36, 0.44), warmPool * 0.72);

    // Subtle enchanted glowing starlight ring encircling the gifts
    float ring1 = exp(-pow((r - 2.35) * 5.2, 2.0)) * (0.34 + 0.2 * sin(uTime * 1.8));
    float ring2 = exp(-pow((r - 3.15) * 6.5, 2.0)) * (0.16 + 0.12 * cos(uTime * 1.4));
    snowCol += mix(uGlowColor, uAccentColor, 0.4) * (ring1 * 0.45 + ring2 * 0.3);

    // Crisp winter ice crystal glints across snow
    vec2 cell = floor(vPos.xz * 20.0);
    float n = hash(cell);
    if (n > 0.958) {
      float glint = pow(0.5 + 0.5 * sin(uTime * 3.4 + n * 95.0), 5.0);
      snowCol += vec3(0.96, 0.98, 1.0) * glint * 0.58 * (1.0 - smoothstep(1.4, 7.5, r));
    }

    gl_FragColor = vec4(snowCol, edgeFade * 0.96);
  }
`;
