import * as THREE from 'three';

/**
 * Generates a high-contrast studio+winter procedural environment map in memory
 * so glass ornaments, metallic gold ribbons, and bead garlands gleam brightly.
 */
export function createProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#091326');

  const panels: Array<{ pos: [number, number, number]; r: number; color: string; intensity: number }> = [
    { pos: [6, 9, 6], r: 4.5, color: '#fff0bf', intensity: 3.0 },
    { pos: [-8, 6, 5], r: 4.0, color: '#93c5fd', intensity: 2.2 },
    { pos: [2, 11, -7], r: 3.8, color: '#fde68a', intensity: 2.6 },
    { pos: [-6, -4, -6], r: 4.5, color: '#fb7185', intensity: 1.6 },
    { pos: [7, -2, -3], r: 3.5, color: '#38bdf8', intensity: 1.7 },
    { pos: [0, 3, 10], r: 3.0, color: '#ffffff', intensity: 2.5 },
  ];

  const created: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  panels.forEach((p) => {
    const geo = new THREE.SphereGeometry(p.r, 14, 14);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    envScene.add(mesh);
    created.push({ geo, mat });
  });

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  created.forEach(({ geo, mat }) => {
    geo.dispose();
    mat.dispose();
  });

  return renderTarget.texture;
}

/**
 * Soft radial starburst glow sprite texture with subtle crisp 4-way light rays.
 */
export function createStarburstTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Radial core aura
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.14, 'rgba(255, 246, 210, 0.85)');
  grad.addColorStop(0.36, 'rgba(255, 214, 130, 0.30)');
  grad.addColorStop(0.7, 'rgba(255, 180, 90, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 160, 70, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate diagonal & cardinal celestial light rays
  const drawRay = (angle: number, length: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);
    const rayGrad = ctx.createLinearGradient(-length, 0, length, 0);
    rayGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rayGrad.addColorStop(0.42, `rgba(255,248,220,${alpha * 0.45})`);
    rayGrad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    rayGrad.addColorStop(0.58, `rgba(255,248,220,${alpha * 0.45})`);
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawRay(0, half * 0.96, 4.5, 0.72);
  drawRay(Math.PI / 2, half * 0.96, 4.5, 0.72);
  drawRay(Math.PI / 4, half * 0.65, 2.8, 0.42);
  drawRay(-Math.PI / 4, half * 0.65, 2.8, 0.42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural diagonal candy-cane stripe canvas texture.
 */
export function createCandyCaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fffaf5';
  ctx.fillRect(0, 0, 64, 256);

  ctx.fillStyle = '#dc2626';
  for (let y = -64; y < 320; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 26);
    ctx.lineTo(64, y + 40);
    ctx.lineTo(0, y + 14);
    ctx.closePath();
    ctx.fill();
  }

  // Thin festive gold pinstripe
  ctx.fillStyle = '#fbbf24';
  for (let y = -64; y < 320; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y + 16);
    ctx.lineTo(64, y + 42);
    ctx.lineTo(64, y + 45);
    ctx.lineTo(0, y + 19);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpted 3D evergreen bough tier with dramatic drooping frond lobes and
 * normalized shade factors stored in vertex colors (R = depth shade, G = frost tip mask)
 * so themes can recolor the foliage seamlessly!
 */
export function createSculptedBoughGeometry(
  radius: number,
  height: number,
  lobes: number,
  seedOffset: number
): THREE.BufferGeometry {
  const radialSegs = lobes * 9;
  const heightSegs = 12;
  const geo = new THREE.ConeGeometry(radius, height, radialSegs, heightSegs, false);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // 0 at top apex, 1 at bottom rim
    const t = THREE.MathUtils.clamp((height * 0.5 - v.y) / height, 0, 1);
    const rXZ = Math.hypot(v.x, v.z);

    let frostMask = 0;
    let lobeFactor = 0.5;

    if (rXZ > 0.001 && t > 0.03) {
      const angle = Math.atan2(v.z, v.x);
      const lobe1 = Math.cos(angle * lobes + seedOffset);
      const lobe2 = Math.sin(angle * (lobes * 2) - seedOffset * 1.6) * 0.35;
      const lobe3 = Math.cos(angle * (lobes * 3) + seedOffset * 0.9) * 0.14;
      const flare = Math.pow(t, 1.25);

      const radialMod = 1.0 + (lobe1 * 0.19 + lobe2 * 0.075 + lobe3 * 0.035) * flare;
      v.x *= radialMod;
      v.z *= radialMod;

      // Natural pine branch sag + gentle upturned snow-laden tips
      v.y -= lobe1 * 0.11 * flare;
      v.y += Math.pow(flare, 2.3) * 0.095;

      lobeFactor = THREE.MathUtils.clamp(0.5 + lobe1 * 0.4 + lobe2 * 0.15, 0, 1);
      // Frost accumulates on outer upper tips of branch lobes
      frostMask = THREE.MathUtils.smoothstep(t, 0.52, 0.98) * THREE.MathUtils.smoothstep(lobeFactor, 0.32, 0.88);
    }

    pos.setXYZ(i, v.x, v.y, v.z);

    // Encode rich evergreen shading + subtle frost highlights in vertex color
    // Base neutral-warm gradient modulated by material.color!
    const shade = THREE.MathUtils.lerp(0.48, 1.05, lobeFactor * (0.4 + 0.6 * t));
    const snowBoost = frostMask * 1.45;
    colors[i * 3] = Math.min(2.0, shade * 0.92 + snowBoost);
    colors[i * 3 + 1] = Math.min(2.0, shade * 1.04 + snowBoost);
    colors[i * 3 + 2] = Math.min(2.0, shade * 0.98 + snowBoost * 1.15);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Faceted pine frond cluster geometry for InstancedMesh (1 draw call for ~300 lush outer branches!)
 */
export function createPineSprigGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.18, 0.54, 5, 3);
  // Orient cone outward along +Z with slight upward scoop
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0, 0.22);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const tipNorm = THREE.MathUtils.clamp(v.z / 0.48, 0, 1);
    // Flatten slightly vertically like real flat fir needles
    v.y *= 0.52;
    v.y += Math.pow(tipNorm, 1.8) * 0.05;
    pos.setXYZ(i, v.x, v.y, v.z);

    // Frosted outer tip, rich deep shadow at branch stem
    const frost = THREE.MathUtils.smoothstep(tipNorm, 0.55, 1.0);
    const base = THREE.MathUtils.lerp(0.5, 1.0, tipNorm);
    colors[i * 3] = base * 0.95 + frost * 1.35;
    colors[i * 3 + 1] = base * 1.05 + frost * 1.38;
    colors[i * 3 + 2] = base * 1.0 + frost * 1.5;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth golden helical ribbon tube spiraling gracefully around the tree.
 */
export function createSpiralGarlandRibbonGeometry(
  phaseOffset = 0,
  turns = 4.6,
  tubeRadius = 0.036
): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = THREE.MathUtils.lerp(-2.06, 2.86, t);
    const radius = THREE.MathUtils.lerp(2.08, 0.22, Math.pow(t, 0.91));
    // Slight festive wave dip along the spiral
    const swag = Math.sin(t * turns * Math.PI * 6.0) * 0.045 * (1.0 - t * 0.6);
    const angle = t * turns * Math.PI * 2 + phaseOffset;
    points.push(
      new THREE.Vector3(Math.cos(angle) * radius, y + swag, Math.sin(angle) * radius)
    );
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, 160, tubeRadius, 6, false);
}

/**
 * Creates a 3D J-hook candy cane geometry.
 */
export function createCandyCaneGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector3(0, -0.17, 0),
    new THREE.Vector3(0, 0.05, 0),
    new THREE.Vector3(0.015, 0.14, 0),
    new THREE.Vector3(0.065, 0.175, 0),
    new THREE.Vector3(0.115, 0.145, 0),
    new THREE.Vector3(0.125, 0.085, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 20, 0.025, 8, false);
}

/**
 * Creates a cute 3D decorative ribbon bow group (2 plump loops + 2 trailing tails + knot).
 */
export function createRibbonBowGeometry(): THREE.BufferGeometry {
  // Single compact custom geometry built by combining bow parts via a merged buffer
  const geometries: THREE.BufferGeometry[] = [];

  const leftLoop = new THREE.TorusGeometry(0.075, 0.025, 7, 14);
  leftLoop.scale(1.15, 0.85, 0.7);
  leftLoop.rotateZ(0.32);
  leftLoop.translate(-0.075, 0.02, 0);
  geometries.push(leftLoop);

  const rightLoop = new THREE.TorusGeometry(0.075, 0.025, 7, 14);
  rightLoop.scale(1.15, 0.85, 0.7);
  rightLoop.rotateZ(-0.32);
  rightLoop.translate(0.075, 0.02, 0);
  geometries.push(rightLoop);

  const knot = new THREE.SphereGeometry(0.036, 8, 8);
  knot.scale(1.0, 0.9, 0.75);
  geometries.push(knot);

  const tailLeft = new THREE.ConeGeometry(0.032, 0.17, 4);
  tailLeft.scale(1.0, 1.0, 0.35);
  tailLeft.rotateZ(-0.26);
  tailLeft.translate(-0.045, -0.09, 0);
  geometries.push(tailLeft);

  const tailRight = new THREE.ConeGeometry(0.032, 0.17, 4);
  tailRight.scale(1.0, 1.0, 0.35);
  tailRight.rotateZ(0.26);
  tailRight.translate(0.045, -0.09, 0);
  geometries.push(tailRight);

  return mergeNonIndexedGeometries(geometries);
}

function mergeNonIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    ni.computeVertexNormals();
    return ni;
  });

  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    positions.set(pos.array as Float32Array, offset * 3);
    normals.set(norm.array as Float32Array, offset * 3);
    offset += pos.count;
    g.dispose();
  }
  geos.forEach((g) => g.dispose());

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Faceted 3D star geometry (supports 5-point classic or 8-point Bethlehem star).
 */
export function createFacetedStarGeometry(
  outerRadius = 0.52,
  innerRadius = 0.18,
  thickness = 0.15,
  points = 8
): THREE.BufferGeometry {
  const vertices: number[] = [];
  const totalTips = points * 2;

  const ring: Array<[number, number]> = [];
  for (let i = 0; i < totalTips; i++) {
    const angle = (i / totalTips) * Math.PI * 2 - Math.PI / 2;
    // For 8-point Bethlehem star, alternate long cardinal points and shorter diagonal points
    const isMajor = points === 8 ? i % 4 === 0 : i % 2 === 0;
    const isTip = i % 2 === 0;
    const r = !isTip
      ? innerRadius
      : isMajor
      ? outerRadius
      : outerRadius * 0.72;
    ring.push([Math.cos(angle) * r, -Math.sin(angle) * r]);
  }

  const frontApex: [number, number, number] = [0, 0, thickness];
  const backApex: [number, number, number] = [0, 0, -thickness];

  for (let i = 0; i < totalTips; i++) {
    const next = (i + 1) % totalTips;
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[next];

    vertices.push(frontApex[0], frontApex[1], frontApex[2], x0, y0, 0, x1, y1, 0);
    vertices.push(backApex[0], backApex[1], backApex[2], x1, y1, 0, x0, y0, 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export interface GiftBoxItem {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  baseY: number;
  jumpTime: number;
}

/**
 * Creates a generous festive arrangement of wrapped luxury gift boxes & glowing lanterns
 * around the velvet tree skirt.
 */
export function createGiftBoxes(envMap: THREE.Texture): GiftBoxItem[] {
  const specs = [
    { x: -1.05, z: 1.24, w: 0.54, h: 0.42, d: 0.52, rot: 0.32, box: '#b91c1c', rib: '#fcd34d' },
    { x: 1.06, z: 1.04, w: 0.46, h: 0.52, d: 0.46, rot: -0.42, box: '#1d4ed8', rib: '#f8fafc' },
    { x: -0.22, z: 1.56, w: 0.42, h: 0.30, d: 0.50, rot: 0.14, box: '#047857', rib: '#fde047' },
    { x: 0.45, z: 1.46, w: 0.34, h: 0.34, d: 0.34, rot: -0.18, box: '#f59e0b', rib: '#991b1c' },
    { x: 1.46, z: -0.35, w: 0.54, h: 0.38, d: 0.48, rot: 0.72, box: '#7e22ce', rib: '#fbcfe8' },
    { x: -1.48, z: -0.32, w: 0.48, h: 0.44, d: 0.48, rot: -0.68, box: '#d97706', rib: '#fef3c7' },
    { x: 0.25, z: -1.52, w: 0.56, h: 0.40, d: 0.46, rot: 0.22, box: '#be123c', rib: '#fde68a' },
    { x: -0.82, z: -1.32, w: 0.40, h: 0.32, d: 0.40, rot: -0.35, box: '#0f766e', rib: '#f8fafc' },
  ];

  const items: GiftBoxItem[] = [];

  specs.forEach((s, index) => {
    const group = new THREE.Group();
    const baseY = -2.52 + s.h * 0.5;
    group.position.set(s.x, baseY, s.z);
    group.rotation.y = s.rot;

    const boxMat = new THREE.MeshStandardMaterial({
      color: s.box,
      roughness: 0.28,
      metalness: 0.25,
      envMap,
      envMapIntensity: 0.85,
    });

    const ribbonMat = new THREE.MeshStandardMaterial({
      color: s.rib,
      roughness: 0.18,
      metalness: 0.82,
      envMap,
      envMapIntensity: 1.25,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), boxMat);
    body.userData = { interactable: 'gift', giftIndex: index };
    group.add(body);

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(s.w * 1.06, s.h * 0.2, s.d * 1.06),
      boxMat
    );
    lid.position.y = s.h * 0.42;
    lid.userData = { interactable: 'gift', giftIndex: index };
    group.add(lid);

    const rib1 = new THREE.Mesh(
      new THREE.BoxGeometry(s.w * 1.08, s.h * 1.04, s.d * 0.15),
      ribbonMat
    );
    rib1.position.y = 0.01;
    group.add(rib1);

    const rib2 = new THREE.Mesh(
      new THREE.BoxGeometry(s.w * 0.15, s.h * 1.04, s.d * 1.08),
      ribbonMat
    );
    rib2.position.y = 0.01;
    group.add(rib2);

    // 4-loop festive bow on top
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2 + Math.PI / 4;
      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(s.w * 0.13, s.w * 0.032, 7, 14),
        ribbonMat
      );
      loop.position.set(Math.cos(a) * s.w * 0.08, s.h * 0.56, Math.sin(a) * s.w * 0.08);
      loop.rotation.y = -a;
      loop.rotation.z = 0.55;
      group.add(loop);
    }

    items.push({
      group,
      hitbox: body,
      baseY,
      jumpTime: -1,
    });
  });

  return items;
}
