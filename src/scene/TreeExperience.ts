import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { SnowLevel, THEMES, ThemeConfig, ThemeId, TreeRenderMode } from '../types';
import {
  bokehFragmentShader,
  bokehVertexShader,
  foliageFragmentShader,
  foliageVertexShader,
  groundFragmentShader,
  groundVertexShader,
  ribbonFragmentShader,
  ribbonVertexShader,
  skyFragmentShader,
  skyVertexShader,
  snowFragmentShader,
  snowVertexShader,
} from './shaders';
import {
  createCandyCaneGeometry,
  createCandyCaneTexture,
  createFacetedStarGeometry,
  createGiftBoxes,
  createPineSprigGeometry,
  createProceduralEnvMap,
  createRibbonBowGeometry,
  createSculptedBoughGeometry,
  createSpiralGarlandRibbonGeometry,
  createStarburstTexture,
  GiftBoxItem,
} from './geometryBuilders';

export type TapTargetType = 'star' | 'ornament' | 'gift' | 'tree';

export interface TreeExperienceCallbacks {
  onTapTarget?: (type: TapTargetType) => void;
  onFirstGesture?: () => void;
}

interface OrnamentItem {
  mesh: THREE.Object3D;
  mat: THREE.MeshStandardMaterial | null;
  baseScale: number;
  pulse: number;
  colorIndex: number;
  phase: number;
  isCandyCane?: boolean;
}

interface FairyBulbMeta {
  heightNorm: number;
  angle: number;
  phase: number;
  colorIndex: number;
}

const MAX_BURST_PARTICLES = 420;

export class TreeExperience {
  private container: HTMLElement;
  private callbacks: TreeExperienceCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;

  private envMap!: THREE.Texture;
  private starburstTexture!: THREE.CanvasTexture;
  private candyCaneTexture!: THREE.CanvasTexture;

  private treeGroup = new THREE.Group();
  private solidTreeGroup = new THREE.Group();
  private boughMaterials: THREE.MeshStandardMaterial[] = [];
  private sprigMat!: THREE.MeshStandardMaterial;
  private snowTuftMat!: THREE.MeshStandardMaterial;
  private garlandRibbonMat!: THREE.MeshStandardMaterial;
  private beadGarlandMat!: THREE.MeshStandardMaterial;
  private bowMat!: THREE.MeshStandardMaterial;
  private skirtMat!: THREE.MeshStandardMaterial;

  // Instanced physical 3D fairy bulbs (1 draw call for ~220 glowing bulbs!)
  private fairyBulbsMesh!: THREE.InstancedMesh;
  private fairyBulbsMeta: FairyBulbMeta[] = [];

  private skyUniforms!: Record<string, THREE.IUniform>;
  private foliageUniforms!: Record<string, THREE.IUniform>;
  private ribbonUniforms!: Record<string, THREE.IUniform>;
  private bokehUniforms!: Record<string, THREE.IUniform>;
  private snowUniforms!: Record<string, THREE.IUniform>;
  private groundUniforms!: Record<string, THREE.IUniform>;

  // Grand dual-layer Bethlehem top star
  private starGroup = new THREE.Group();
  private starMainMesh!: THREE.Mesh;
  private starInnerMesh!: THREE.Mesh;
  private starRingMesh!: THREE.Mesh;
  private starMat!: THREE.MeshStandardMaterial;
  private starHalo!: THREE.Sprite;
  private starHitbox!: THREE.Mesh;
  private starLight!: THREE.PointLight;
  private treeWarmLight!: THREE.PointLight;
  private treeBottomLight!: THREE.PointLight;
  private starSpinBoost = 0;

  private treeHitCone!: THREE.Mesh;
  private ornaments: OrnamentItem[] = [];
  private gifts: GiftBoxItem[] = [];
  private lanternFlames: THREE.Mesh[] = [];
  private interactableMeshes: THREE.Object3D[] = [];

  // Zero-allocation sparkle burst ring buffer
  private burstPoints!: THREE.Points;
  private burstPositions = new Float32Array(MAX_BURST_PARTICLES * 3);
  private burstColors = new Float32Array(MAX_BURST_PARTICLES * 3);
  private burstSizes = new Float32Array(MAX_BURST_PARTICLES);
  private burstVelocities = new Float32Array(MAX_BURST_PARTICLES * 3);
  private burstLife = new Float32Array(MAX_BURST_PARTICLES);
  private burstMaxLife = new Float32Array(MAX_BURST_PARTICLES);
  private burstCursor = 0;

  // State & smooth transitions
  private currentTheme: ThemeConfig = THEMES.classic;
  private renderMode: TreeRenderMode = 'hybrid';
  private particleModeMix = 0;
  private snowTargetDensity = 0.58;
  private autoRotateEnabled = true;
  private waveProgress = -1;

  // Camera reset lerp
  private isResettingCamera = false;
  private resetTargetPos = new THREE.Vector3();
  private resetLookAt = new THREE.Vector3();

  // Touch / Tap discrimination
  private activePointers = new Set<number>();
  private maxPointersInGesture = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerDownTime = 0;
  private hasNotifiedGesture = false;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private clock = new THREE.Clock();
  private rafId: number | null = null;
  private isPaused = false;
  private isDisposed = false;
  private resizeObserver!: ResizeObserver;

  // Scratch colors to avoid per-frame GC pressure
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private tmpBulbPalette: THREE.Color[] = [];

  constructor(container: HTMLElement, callbacks: TreeExperienceCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    for (let i = 0; i < 5; i++) {
      this.tmpBulbPalette.push(new THREE.Color(this.currentTheme.bulbColors[i]));
    }

    this.initRenderer();
    this.initSceneAndCamera();
    this.initSkyAndGround();
    this.initTreeSolidMeshAndSprigs();
    this.initGarlandsAndRibbons();
    this.initFairyLightBulbs();
    this.initTreeParticles();
    this.initSpiralStardust();
    this.initOrnamentsAndTopStar();
    this.initGiftsAndLanterns();
    this.initBokehAndSnow();
    this.initBurstSystem();
    this.initPostprocessing();
    this.bindEvents();

    this.applyCameraFraming(true);
    this.animate();
  }

  private getEffectiveDpr(): number {
    const raw = window.devicePixelRatio || 1;
    const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) < 768;
    return Math.min(raw, isSmallScreen ? 1.75 : 2.0);
  }

  private initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });

    const dpr = this.getEffectiveDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';

    this.container.appendChild(canvas);

    this.envMap = createProceduralEnvMap(this.renderer);
    this.starburstTexture = createStarburstTexture();
    this.candyCaneTexture = createCandyCaneTexture();
  }

  private initSceneAndCamera() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.currentTheme.fogColor, 0.038);

    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 80);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.panSpeed = 0.65;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.92;
    this.controls.minDistance = 3.1;
    this.controls.maxDistance = 16.5;
    this.controls.minPolarAngle = 0.24;
    this.controls.maxPolarAngle = Math.PI * 0.505;
    this.controls.autoRotate = this.autoRotateEnabled;
    this.controls.autoRotateSpeed = 0.78;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    // Rich festive multi-point lighting (balanced ~2/3 cozy night mood)
    const hemiLight = new THREE.HemisphereLight('#b8dcff', '#1e293b', 0.72);
    this.scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight('#e2edff', 0.86);
    moonLight.position.set(-5.5, 10, 6.5);
    this.scene.add(moonLight);

    const fillRimLight = new THREE.DirectionalLight('#fde68a', 0.4);
    fillRimLight.position.set(6, 4, -5);
    this.scene.add(fillRimLight);

    this.treeWarmLight = new THREE.PointLight(this.currentTheme.pointLightColor, 2.8, 12, 1.45);
    this.treeWarmLight.position.set(0, 0.7, 0.4);
    this.scene.add(this.treeWarmLight);

    this.treeBottomLight = new THREE.PointLight(this.currentTheme.pointLightColor, 1.6, 8.5, 1.6);
    this.treeBottomLight.position.set(0, -1.7, 0);
    this.scene.add(this.treeBottomLight);

    this.scene.add(this.treeGroup);
    this.treeGroup.add(this.solidTreeGroup);
  }

  private initSkyAndGround() {
    this.skyUniforms = {
      uSkyTop: { value: new THREE.Color(this.currentTheme.skyTop) },
      uSkyBottom: { value: new THREE.Color(this.currentTheme.skyBottom) },
      uAuroraColor: { value: new THREE.Color(this.currentTheme.foliageSecondary) },
      uAuroraAccent: { value: new THREE.Color(this.currentTheme.ribbonColor) },
      uTime: { value: 0 },
      uAuroraStrength: { value: 0.22 },
    };

    const skyMat = new THREE.ShaderMaterial({
      vertexShader: skyVertexShader,
      fragmentShader: skyFragmentShader,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });

    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(42, 32, 24), skyMat);
    this.scene.add(skyDome);

    this.groundUniforms = {
      uGlowColor: { value: new THREE.Color(this.currentTheme.pointLightColor) },
      uAccentColor: { value: new THREE.Color(this.currentTheme.ribbonColor) },
      uFogColor: { value: new THREE.Color(this.currentTheme.fogColor) },
      uTime: { value: 0 },
    };

    const groundGeo = new THREE.CircleGeometry(11.5, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.ShaderMaterial({
      vertexShader: groundVertexShader,
      fragmentShader: groundFragmentShader,
      uniforms: this.groundUniforms,
      transparent: true,
      depthWrite: false,
    });

    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -2.54;
    this.scene.add(groundMesh);
  }

  private initTreeSolidMeshAndSprigs() {
    // Sturdy warm cedar trunk
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#4a2b16',
      roughness: 0.88,
      metalness: 0.06,
    });
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.38, 1.32, 16),
      trunkMat
    );
    trunk.position.y = -2.02;
    this.solidTreeGroup.add(trunk);

    // Luxury embroidered velvet tree skirt with gleaming golden border trim
    this.skirtMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.skirtColor,
      roughness: 0.72,
      metalness: 0.14,
      envMap: this.envMap,
      envMapIntensity: 0.55,
      transparent: true,
      opacity: 1,
    });
    const skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.56, 0.14, 32),
      this.skirtMat
    );
    skirtMesh.position.y = -2.47;
    this.solidTreeGroup.add(skirtMesh);

    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#92400e',
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.2,
      envMap: this.envMap,
    });
    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.035, 10, 48),
      goldTrimMat
    );
    skirtTrim.rotation.x = Math.PI / 2;
    skirtTrim.position.y = -2.52;
    this.solidTreeGroup.add(skirtTrim);

    // 9 lush overlapping sculpted snow-frosted evergreen bough tiers
    const tiers = [
      { y: -1.56, r: 2.12, h: 1.32, lobes: 13, seed: 0.1 },
      { y: -1.02, r: 1.88, h: 1.24, lobes: 12, seed: 0.9 },
      { y: -0.46, r: 1.64, h: 1.18, lobes: 11, seed: 1.7 },
      { y: 0.08, r: 1.40, h: 1.12, lobes: 10, seed: 2.5 },
      { y: 0.62, r: 1.18, h: 1.04, lobes: 10, seed: 3.3 },
      { y: 1.12, r: 0.96, h: 0.96, lobes: 9, seed: 4.1 },
      { y: 1.60, r: 0.76, h: 0.88, lobes: 8, seed: 4.9 },
      { y: 2.04, r: 0.56, h: 0.80, lobes: 7, seed: 5.7 },
      { y: 2.46, r: 0.37, h: 0.72, lobes: 6, seed: 6.4 },
    ];

    tiers.forEach((t) => {
      const geo = createSculptedBoughGeometry(t.r, t.h, t.lobes, t.seed);
      const mat = new THREE.MeshStandardMaterial({
        color: this.currentTheme.pineMid,
        emissive: this.currentTheme.pineEmissive,
        vertexColors: true,
        roughness: 0.64,
        metalness: 0.1,
        envMap: this.envMap,
        envMapIntensity: 0.55,
        transparent: true,
        opacity: 1.0,
      });
      this.boughMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = t.y;
      this.solidTreeGroup.add(mesh);
    });

    // 280 Instanced 3D pine frond sprigs jutting organically outward (1 draw call!)
    const sprigCount = 280;
    const sprigGeo = createPineSprigGeometry();
    this.sprigMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.pineMid,
      emissive: this.currentTheme.pineEmissive,
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.08,
      envMap: this.envMap,
      envMapIntensity: 0.5,
      transparent: true,
      opacity: 1.0,
    });

    const sprigInst = new THREE.InstancedMesh(sprigGeo, this.sprigMat, sprigCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < sprigCount; i++) {
      const u = i / sprigCount;
      const hNorm = Math.pow(u, 0.76);
      const y = THREE.MathUtils.lerp(-2.02, 2.55, hNorm);
      const r = THREE.MathUtils.lerp(1.78, 0.24, Math.pow(hNorm, 0.92));
      const angle = i * 2.39996323;

      dummy.position.set(
        Math.cos(angle) * r,
        y + (Math.sin(i * 4.3) * 0.07),
        Math.sin(angle) * r
      );
      dummy.rotation.set(0, -angle + Math.PI * 0.5, 0);
      // Slight natural downward branch droop
      dummy.rotateX(0.32 + Math.sin(i * 7.1) * 0.16);
      const scale = THREE.MathUtils.lerp(1.22, 0.52, hNorm) * (0.85 + (i % 5) * 0.08);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      sprigInst.setMatrixAt(i, dummy.matrix);
    }
    sprigInst.instanceMatrix.needsUpdate = true;
    this.solidTreeGroup.add(sprigInst);

    // 190 Fluffy 3D Snow-Frosted Branch Cushions resting on outer drooping pine tips (1 draw call!)
    const snowTuftGeo = new THREE.IcosahedronGeometry(0.11, 1);
    snowTuftGeo.scale(1.45, 0.42, 1.15);
    this.snowTuftMat = new THREE.MeshStandardMaterial({
      color: '#eaf4ff',
      emissive: '#93c5fd',
      emissiveIntensity: 0.12,
      roughness: 0.65,
      metalness: 0.05,
      envMap: this.envMap,
      envMapIntensity: 0.6,
      transparent: true,
      opacity: 1.0,
    });
    const snowTuftMatrices: THREE.Matrix4[] = [];
    tiers.forEach((t, tIdx) => {
      const tufts = t.lobes * 2;
      for (let i = 0; i < tufts; i++) {
        const angle = (i / tufts) * Math.PI * 2 + t.seed + tIdx * 0.2;
        const rOut = t.r * (0.88 + Math.cos(angle * t.lobes + t.seed) * 0.13);
        const yPos = t.y - t.h * 0.34 + (i % 2) * 0.08;
        dummy.position.set(Math.cos(angle) * rOut, yPos, Math.sin(angle) * rOut);
        dummy.rotation.set(0.28, -angle + Math.PI * 0.5, (i % 3 - 1) * 0.12);
        const s = THREE.MathUtils.lerp(1.18, 0.48, tIdx / tiers.length) * (0.85 + (i % 4) * 0.1);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        snowTuftMatrices.push(dummy.matrix.clone());
      }
    });
    const snowTuftInst = new THREE.InstancedMesh(
      snowTuftGeo,
      this.snowTuftMat,
      snowTuftMatrices.length
    );
    snowTuftMatrices.forEach((m, i) => snowTuftInst.setMatrixAt(i, m));
    snowTuftInst.instanceMatrix.needsUpdate = true;
    this.solidTreeGroup.add(snowTuftInst);

    // Invisible raycast cone for tapping anywhere on the tree silhouette
    const hitConeGeo = new THREE.ConeGeometry(2.15, 5.45, 20, 1);
    this.treeHitCone = new THREE.Mesh(hitConeGeo, new THREE.MeshBasicMaterial({ visible: false }));
    this.treeHitCone.position.y = 0.48;
    this.treeHitCone.userData = { interactable: 'tree' };
    this.treeGroup.add(this.treeHitCone);
    this.interactableMeshes.push(this.treeHitCone);
  }

  private initGarlandsAndRibbons() {
    // 1. Two intertwined sculpted 3D metallic silk spiral ribbons wrapping the tree
    this.garlandRibbonMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.garlandMetal,
      emissive: this.currentTheme.garlandEmissive,
      emissiveIntensity: 0.28,
      metalness: 0.88,
      roughness: 0.2,
      envMap: this.envMap,
      envMapIntensity: 1.25,
    });

    const spiral1 = new THREE.Mesh(
      createSpiralGarlandRibbonGeometry(0, 4.6, 0.036),
      this.garlandRibbonMat
    );
    const spiral2 = new THREE.Mesh(
      createSpiralGarlandRibbonGeometry(Math.PI, 4.6, 0.024),
      this.garlandRibbonMat
    );
    this.treeGroup.add(spiral1, spiral2);

    // 2. Draped scalloped catenary pearl/gold bead swags (1 InstancedMesh draw call!)
    const beadGeo = new THREE.SphereGeometry(0.034, 8, 8);
    this.beadGarlandMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.garlandMetal,
      emissive: this.currentTheme.garlandEmissive,
      emissiveIntensity: 0.2,
      metalness: 0.92,
      roughness: 0.14,
      envMap: this.envMap,
      envMapIntensity: 1.3,
    });

    const beadTransforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const swagTiers = [
      { y: -1.62, r: 1.98, swags: 8, dip: 0.24, beadsPerSwag: 7 },
      { y: -0.92, r: 1.66, swags: 7, dip: 0.22, beadsPerSwag: 7 },
      { y: -0.18, r: 1.36, swags: 6, dip: 0.20, beadsPerSwag: 7 },
      { y: 0.56, r: 1.06, swags: 6, dip: 0.18, beadsPerSwag: 6 },
      { y: 1.28, r: 0.78, swags: 5, dip: 0.15, beadsPerSwag: 6 },
      { y: 1.92, r: 0.52, swags: 4, dip: 0.12, beadsPerSwag: 5 },
    ];

    swagTiers.forEach((tier, tIdx) => {
      const totalInTier = tier.swags * tier.beadsPerSwag;
      for (let i = 0; i < totalInTier; i++) {
        const u = i / totalInTier;
        const angle = u * Math.PI * 2 + tIdx * 0.45;
        const swagPhase = (i % tier.beadsPerSwag) / tier.beadsPerSwag;
        // Parabolic catenary droop between branch anchors
        const droop = Math.sin(swagPhase * Math.PI) * tier.dip;
        const outR = tier.r + Math.sin(swagPhase * Math.PI) * 0.08;

        dummy.position.set(
          Math.cos(angle) * outR,
          tier.y - droop,
          Math.sin(angle) * outR
        );
        const s = 0.85 + Math.sin(swagPhase * Math.PI) * 0.32;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        beadTransforms.push(dummy.matrix.clone());
      }
    });

    const beadsInst = new THREE.InstancedMesh(
      beadGeo,
      this.beadGarlandMat,
      beadTransforms.length
    );
    beadTransforms.forEach((m, i) => beadsInst.setMatrixAt(i, m));
    beadsInst.instanceMatrix.needsUpdate = true;
    this.treeGroup.add(beadsInst);

    // 3. 32 Festive 3D Satin Ribbon Bows tucked around the tree (1 InstancedMesh draw call!)
    const bowGeo = createRibbonBowGeometry();
    this.bowMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.bowColor,
      emissive: this.currentTheme.bowColor,
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.25,
      envMap: this.envMap,
      envMapIntensity: 0.9,
    });

    const bowCount = 32;
    const bowsInst = new THREE.InstancedMesh(bowGeo, this.bowMat, bowCount);
    for (let i = 0; i < bowCount; i++) {
      const hNorm = 0.08 + (i / bowCount) * 0.78;
      const y = THREE.MathUtils.lerp(-1.95, 2.38, hNorm);
      const r = THREE.MathUtils.lerp(2.04, 0.42, Math.pow(hNorm, 0.92));
      const angle = i * 2.39996323 + 0.6;

      dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      dummy.lookAt(Math.cos(angle) * (r + 1), y + 0.12, Math.sin(angle) * (r + 1));
      const scale = THREE.MathUtils.lerp(1.22, 0.72, hNorm);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      bowsInst.setMatrixAt(i, dummy.matrix);
    }
    bowsInst.instanceMatrix.needsUpdate = true;
    this.treeGroup.add(bowsInst);
  }

  private initFairyLightBulbs() {
    // 220 physical 3D glass fairy bulbs arranged along glowing spiral strands (1 draw call!)
    const bulbCount = 220;
    const bulbGeo = new THREE.SphereGeometry(0.044, 8, 8);
    // MeshBasicMaterial with HDR color multiplier (>1.0) triggers silky UnrealBloom glow!
    const bulbMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    });

    this.fairyBulbsMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < bulbCount; i++) {
      const t = i / bulbCount;
      const y = THREE.MathUtils.lerp(-2.06, 2.86, t);
      const baseR = THREE.MathUtils.lerp(2.14, 0.2, Math.pow(t, 0.91));
      const strand = i % 2;
      const angle = t * 7.8 * Math.PI * 2 + strand * Math.PI;
      const rJitter = baseR + Math.sin(i * 3.1) * 0.06;

      dummy.position.set(Math.cos(angle) * rJitter, y, Math.sin(angle) * rJitter);
      const s = 0.85 + (i % 4) * 0.14;
      dummy.scale.set(s, s * 1.25, s);
      dummy.updateMatrix();
      this.fairyBulbsMesh.setMatrixAt(i, dummy.matrix);
      this.fairyBulbsMesh.setColorAt(i, this.tmpBulbPalette[i % 5]);

      this.fairyBulbsMeta.push({
        heightNorm: t,
        angle,
        phase: (i * 1.73) % (Math.PI * 2),
        colorIndex: i % 5,
      });
    }
    this.fairyBulbsMesh.instanceMatrix.needsUpdate = true;
    if (this.fairyBulbsMesh.instanceColor) {
      this.fairyBulbsMesh.instanceColor.needsUpdate = true;
    }
    this.treeGroup.add(this.fairyBulbsMesh);
  }

  private initTreeParticles() {
    const count = 6200;
    const positions = new Float32Array(count * 3);
    const randoms = new Float32Array(count);
    const sizes = new Float32Array(count);
    const roles = new Float32Array(count);
    const heightNorms = new Float32Array(count);
    const angles = new Float32Array(count);

    const minY = -2.1;
    const maxY = 2.98;

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const hNorm = 1.0 - Math.pow(u, 0.64);
      const y = THREE.MathUtils.lerp(minY, maxY, hNorm);

      const baseConeR = THREE.MathUtils.lerp(2.15, 0.12, Math.pow(hNorm, 0.91));
      const tierWave = 0.88 + 0.17 * Math.sin(hNorm * Math.PI * 16.0);
      const maxR = baseConeR * tierWave;

      const angle = i * 2.39996323 + (Math.random() - 0.5) * 0.28;
      const shellBias = Math.pow(Math.random(), 0.28);
      const r = maxR * (0.28 + 0.76 * shellBias);

      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.08;
      positions[i * 3 + 2] = Math.sin(angle) * r;

      randoms[i] = Math.random();
      heightNorms[i] = hNorm;
      angles[i] = angle;

      const roleRoll = Math.random();
      if (roleRoll < 0.48) {
        roles[i] = 0.15;
        sizes[i] = 0.22 + Math.random() * 0.18;
      } else if (roleRoll < 0.72) {
        roles[i] = 0.55;
        sizes[i] = 0.25 + Math.random() * 0.22;
      } else {
        roles[i] = 0.95;
        sizes[i] = 0.4 + Math.random() * 0.36;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aRole', new THREE.BufferAttribute(roles, 1));
    geo.setAttribute('aHeightNorm', new THREE.BufferAttribute(heightNorms, 1));
    geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));

    this.foliageUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.getEffectiveDpr() },
      uParticleModeMix: { value: 0 },
      uWaveProgress: { value: -1 },
      uPrimaryColor: { value: new THREE.Color(this.currentTheme.foliagePrimary) },
      uSecondaryColor: { value: new THREE.Color(this.currentTheme.foliageSecondary) },
      uPineGlowColor: { value: new THREE.Color('#16a34a') },
      uFestivalMix: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: foliageVertexShader,
      fragmentShader: foliageFragmentShader,
      uniforms: this.foliageUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.treeGroup.add(new THREE.Points(geo, mat));
  }

  private initSpiralStardust() {
    const count = 1600;
    const dummyPositions = new Float32Array(count * 3);
    const progress = new Float32Array(count);
    const offsets = new Float32Array(count);
    const strands = new Float32Array(count);
    const scales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      progress[i] = i / count;
      offsets[i] = Math.random();
      strands[i] = i % 2 === 0 ? 0.0 : 1.0;
      scales[i] = 0.18 + Math.random() * 0.3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dummyPositions, 3));
    geo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));
    geo.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 1));
    geo.setAttribute('aStrand', new THREE.BufferAttribute(strands, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 6.5);

    this.ribbonUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.getEffectiveDpr() },
      uWaveProgress: { value: -1 },
      uRibbonColor: { value: new THREE.Color(this.currentTheme.ribbonColor) },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: ribbonVertexShader,
      fragmentShader: ribbonFragmentShader,
      uniforms: this.ribbonUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.treeGroup.add(new THREE.Points(geo, mat));
  }

  private initOrnamentsAndTopStar() {
    // 1. Grand Dual-Layered 3D Bethlehem Star + Celestial Halo Ring
    this.starGroup.position.set(0, 3.22, 0);
    this.treeGroup.add(this.starGroup);

    const outerStarGeo = createFacetedStarGeometry(0.56, 0.18, 0.16, 8);
    this.starMat = new THREE.MeshStandardMaterial({
      color: this.currentTheme.starColor,
      emissive: this.currentTheme.starGlow,
      emissiveIntensity: 1.12,
      metalness: 0.85,
      roughness: 0.12,
      envMap: this.envMap,
      envMapIntensity: 1.3,
    });
    this.starMainMesh = new THREE.Mesh(outerStarGeo, this.starMat);
    this.starGroup.add(this.starMainMesh);

    const innerStarGeo = createFacetedStarGeometry(0.32, 0.11, 0.19, 4);
    this.starInnerMesh = new THREE.Mesh(innerStarGeo, this.starMat);
    this.starInnerMesh.rotation.z = Math.PI / 4;
    this.starGroup.add(this.starInnerMesh);

    const haloRingGeo = new THREE.TorusGeometry(0.46, 0.018, 10, 40);
    this.starRingMesh = new THREE.Mesh(haloRingGeo, this.starMat);
    this.starGroup.add(this.starRingMesh);

    // Generous mobile touch hitbox around top star
    this.starHitbox = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.starHitbox.position.copy(this.starGroup.position);
    this.starHitbox.userData = { interactable: 'star' };
    this.treeGroup.add(this.starHitbox);
    this.interactableMeshes.push(this.starHitbox);

    // Optical starburst ray halo sprite
    const haloMat = new THREE.SpriteMaterial({
      map: this.starburstTexture,
      color: this.currentTheme.starGlow,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHalo = new THREE.Sprite(haloMat);
    this.starHalo.position.copy(this.starGroup.position);
    this.starHalo.scale.set(2.25, 2.25, 1.0);
    this.treeGroup.add(this.starHalo);

    this.starLight = new THREE.PointLight(this.currentTheme.starGlow, 2.3, 8.5, 1.5);
    this.starLight.position.set(0, 3.25, 0.3);
    this.treeGroup.add(this.starLight);

    // 2. Luxury Assorted Interactive Ornaments (Glossy Baubles with Gold Bands, Crystal Finials, Mini Stars & Candy Canes)
    const sphereGeo = new THREE.SphereGeometry(0.13, 20, 20);
    const bandGeo = new THREE.TorusGeometry(0.131, 0.014, 8, 22);
    bandGeo.rotateX(Math.PI / 2);

    const finialGeo = new THREE.OctahedronGeometry(0.135, 0);
    finialGeo.scale(0.76, 1.4, 0.76);

    const miniStarGeo = createFacetedStarGeometry(0.145, 0.06, 0.045, 5);
    const candyCaneGeo = createCandyCaneGeometry();

    const capGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.046, 10);
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#92400e',
      emissiveIntensity: 0.25,
      metalness: 0.95,
      roughness: 0.14,
      envMap: this.envMap,
      envMapIntensity: 1.5,
    });

    const candyMat = new THREE.MeshStandardMaterial({
      map: this.candyCaneTexture,
      roughness: 0.22,
      metalness: 0.15,
      envMap: this.envMap,
      envMapIntensity: 0.8,
    });

    const ringConfigs = [
      { y: -1.82, r: 1.98, count: 11, offset: 0.0 },
      { y: -1.16, r: 1.72, count: 10, offset: 0.32 },
      { y: -0.46, r: 1.45, count: 9, offset: 0.64 },
      { y: 0.24, r: 1.18, count: 8, offset: 0.96 },
      { y: 0.92, r: 0.92, count: 7, offset: 1.28 },
      { y: 1.56, r: 0.68, count: 5, offset: 1.64 },
      { y: 2.14, r: 0.44, count: 4, offset: 2.0 },
    ];

    let idx = 0;
    ringConfigs.forEach((ring) => {
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + ring.offset;
        const jitterAngle = angle + Math.sin(idx * 7.3) * 0.12;
        const jitterY = ring.y + Math.cos(idx * 5.1) * 0.09;
        const r = ring.r * (0.98 + Math.sin(idx * 3.7) * 0.05);

        const pos = new THREE.Vector3(
          Math.cos(jitterAngle) * r,
          jitterY,
          Math.sin(jitterAngle) * r
        );

        const variant = idx % 6;
        const baseScale = 0.92 + (idx % 3) * 0.12;

        if (variant === 5) {
          // Festive Striped 3D Candy Cane!
          const cane = new THREE.Mesh(candyCaneGeo, candyMat);
          cane.position.copy(pos);
          cane.lookAt(Math.cos(jitterAngle) * (r + 1), jitterY, Math.sin(jitterAngle) * (r + 1));
          cane.rotateY(0.5);
          cane.rotateZ((idx % 2 === 0 ? 1 : -1) * 0.24);
          cane.scale.setScalar(baseScale * 1.15);
          cane.userData = { interactable: 'ornament', ornamentIndex: idx };

          this.treeGroup.add(cane);
          this.interactableMeshes.push(cane);
          this.ornaments.push({
            mesh: cane,
            mat: null,
            baseScale: baseScale * 1.15,
            pulse: 0,
            colorIndex: idx % 5,
            phase: idx * 1.23,
            isCandyCane: true,
          });
        } else {
          const colorIndex = idx % 5;
          const hex = this.currentTheme.ornamentColors[colorIndex];
          const mat = new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: 0.22,
            metalness: 0.88,
            roughness: 0.11,
            envMap: this.envMap,
            envMapIntensity: 1.45,
          });

          const geo =
            variant === 3 ? finialGeo : variant === 4 ? miniStarGeo : sphereGeo;
          const mesh = new THREE.Mesh(geo, mat);
          mesh.scale.setScalar(baseScale);
          mesh.position.copy(pos);
          if (variant === 4) {
            mesh.lookAt(Math.cos(jitterAngle) * (r + 1), jitterY, Math.sin(jitterAngle) * (r + 1));
          }
          mesh.userData = { interactable: 'ornament', ornamentIndex: idx };

          // Decorative metallic band + crown cap on sphere baubles
          if (variant < 3) {
            if (variant === 0) {
              const band = new THREE.Mesh(bandGeo, goldMat);
              mesh.add(band);
            }
            const cap = new THREE.Mesh(capGeo, goldMat);
            cap.position.y = 0.13;
            mesh.add(cap);
          } else if (variant === 3) {
            const cap = new THREE.Mesh(capGeo, goldMat);
            cap.position.y = 0.175;
            mesh.add(cap);
          }

          this.treeGroup.add(mesh);
          this.interactableMeshes.push(mesh);
          this.ornaments.push({
            mesh,
            mat,
            baseScale,
            pulse: 0,
            colorIndex,
            phase: idx * 1.37,
          });
        }

        idx++;
      }
    });
  }

  private initGiftsAndLanterns() {
    this.gifts = createGiftBoxes(this.envMap);
    this.gifts.forEach((gift) => {
      this.treeGroup.add(gift.group);
      gift.group.children.forEach((child) => {
        if (child.userData?.interactable === 'gift') {
          this.interactableMeshes.push(child);
        }
      });
    });

    // 4 Cozy Glowing Miniature Lanterns around the snow clearing
    const lanternAngles = [0.68, 2.38, 3.82, 5.45];
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.82,
      roughness: 0.3,
      envMap: this.envMap,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffcf66').multiplyScalar(1.28),
      toneMapped: false,
    });

    lanternAngles.forEach((a) => {
      const r = 2.15;
      const lantern = new THREE.Group();
      lantern.position.set(Math.cos(a) * r, -2.53, Math.sin(a) * r);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 6), frameMat);
      base.position.y = 0.025;
      lantern.add(base);

      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.22, 6),
        new THREE.MeshStandardMaterial({
          color: '#fef3c7',
          emissive: '#f59e0b',
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.55,
          roughness: 0.15,
        })
      );
      glass.position.y = 0.16;
      lantern.add(glass);

      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), flameMat);
      flame.scale.set(0.85, 1.35, 0.85);
      flame.position.y = 0.14;
      lantern.add(flame);
      this.lanternFlames.push(flame);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.1, 6), frameMat);
      roof.position.y = 0.32;
      lantern.add(roof);

      this.treeGroup.add(lantern);
    });
  }

  private initBokehAndSnow() {
    // 1. Floating dreamy bokeh orbs rising around the tree (1 draw call!)
    const bokehCount = 95;
    const bPos = new Float32Array(bokehCount * 3);
    const bSeed = new Float32Array(bokehCount);
    const bScale = new Float32Array(bokehCount);
    const bSpeed = new Float32Array(bokehCount);

    for (let i = 0; i < bokehCount; i++) {
      const radius = 2.0 + Math.sqrt(Math.random()) * 5.8;
      const theta = Math.random() * Math.PI * 2;
      bPos[i * 3] = Math.cos(theta) * radius;
      bPos[i * 3 + 1] = Math.random() * 9.0;
      bPos[i * 3 + 2] = Math.sin(theta) * radius;
      bSeed[i] = Math.random();
      bScale[i] = 0.28 + Math.random() * 0.55;
      bSpeed[i] = 0.16 + Math.random() * 0.24;
    }

    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    bokehGeo.setAttribute('aSeed', new THREE.BufferAttribute(bSeed, 1));
    bokehGeo.setAttribute('aScale', new THREE.BufferAttribute(bScale, 1));
    bokehGeo.setAttribute('aSpeed', new THREE.BufferAttribute(bSpeed, 1));
    bokehGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 12.0);

    this.bokehUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.getEffectiveDpr() },
      uPrimaryColor: { value: new THREE.Color(this.currentTheme.foliagePrimary) },
      uSecondaryColor: { value: new THREE.Color(this.currentTheme.ribbonColor) },
    };

    const bokehMat = new THREE.ShaderMaterial({
      vertexShader: bokehVertexShader,
      fragmentShader: bokehFragmentShader,
      uniforms: this.bokehUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Points(bokehGeo, bokehMat));

    // 2. 3D Falling Snow (1 draw call!)
    const snowCount = 1400;
    const positions = new Float32Array(snowCount * 3);
    const seeds = new Float32Array(snowCount);
    const scales = new Float32Array(snowCount);
    const speeds = new Float32Array(snowCount);

    for (let i = 0; i < snowCount; i++) {
      const radius = 1.2 + Math.sqrt(Math.random()) * 9.8;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = Math.random() * 13.5;
      positions[i * 3 + 2] = Math.sin(theta) * radius;
      seeds[i] = Math.random();
      scales[i] = 0.14 + Math.random() * 0.24;
      speeds[i] = 0.52 + Math.random() * 0.85;
    }

    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    snowGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    snowGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 16.0);

    this.snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.getEffectiveDpr() },
      uSnowDensity: { value: this.snowTargetDensity },
    };

    const snowMat = new THREE.ShaderMaterial({
      vertexShader: snowVertexShader,
      fragmentShader: snowFragmentShader,
      uniforms: this.snowUniforms,
      transparent: true,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(snowGeo, snowMat));
  }

  private initBurstSystem() {
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.burstLife[i] = 0;
      this.burstMaxLife[i] = 1;
      this.burstSizes[i] = 0;
      this.burstPositions[i * 3 + 1] = -999;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.burstSizes, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 20);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: this.getEffectiveDpr() },
      },
      vertexShader: /* glsl */ `
        attribute float size;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(size * uPixelRatio * (135.0 / max(-mvPosition.z, 1.2)), 0.0, 44.0 * uPixelRatio);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = exp(-d * d * 24.0) + (1.0 - smoothstep(0.0, 0.5, d)) * 0.45;
          gl_FragColor = vec4(vColor, clamp(glow, 0.0, 1.0));
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.burstPoints = new THREE.Points(geo, mat);
    this.burstPoints.frustumCulled = false;
    this.scene.add(this.burstPoints);
  }

  private spawnSparkleBurst(worldOrigin: THREE.Vector3, count = 48, golden = false) {
    const palette = golden
      ? ['#fffbeb', '#fde047', '#fbbf24', '#f59e0b']
      : this.currentTheme.ornamentColors;

    for (let i = 0; i < count; i++) {
      const idx = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST_PARTICLES;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = (golden ? 1.9 : 1.3) + Math.random() * (golden ? 2.6 : 1.8);

      this.burstPositions[idx * 3] = worldOrigin.x;
      this.burstPositions[idx * 3 + 1] = worldOrigin.y;
      this.burstPositions[idx * 3 + 2] = worldOrigin.z;

      this.burstVelocities[idx * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.burstVelocities[idx * 3 + 1] = Math.cos(phi) * speed + 0.7;
      this.burstVelocities[idx * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const cHex = palette[i % palette.length];
      this.tmpColorA.set(cHex).lerp(this.tmpColorB.set('#ffffff'), 0.38);
      this.burstColors[idx * 3] = this.tmpColorA.r;
      this.burstColors[idx * 3 + 1] = this.tmpColorA.g;
      this.burstColors[idx * 3 + 2] = this.tmpColorA.b;

      const maxL = 0.7 + Math.random() * 0.55;
      this.burstMaxLife[idx] = maxL;
      this.burstLife[idx] = maxL;
      this.burstSizes[idx] = 0.36 + Math.random() * 0.3;
    }
  }

  private updateBurstParticles(dt: number) {
    let anyAlive = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const life = this.burstLife[i];
      if (life <= 0) continue;

      anyAlive = true;
      const nextLife = life - dt;
      this.burstLife[i] = nextLife;

      if (nextLife <= 0) {
        this.burstSizes[i] = 0;
        this.burstPositions[i * 3 + 1] = -999;
        continue;
      }

      this.burstVelocities[i * 3] *= 0.96;
      this.burstVelocities[i * 3 + 1] = this.burstVelocities[i * 3 + 1] * 0.96 - 2.1 * dt;
      this.burstVelocities[i * 3 + 2] *= 0.96;

      this.burstPositions[i * 3] += this.burstVelocities[i * 3] * dt;
      this.burstPositions[i * 3 + 1] += this.burstVelocities[i * 3 + 1] * dt;
      this.burstPositions[i * 3 + 2] += this.burstVelocities[i * 3 + 2] * dt;

      const ratio = nextLife / this.burstMaxLife[i];
      this.burstSizes[i] = 0.52 * Math.pow(ratio, 0.65);
    }

    if (anyAlive) {
      this.burstPoints.geometry.attributes.position.needsUpdate = true;
      this.burstPoints.geometry.attributes.color.needsUpdate = true;
      this.burstPoints.geometry.attributes.size.needsUpdate = true;
    }
  }

  private initPostprocessing() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);

    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.getEffectiveDpr());
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(this.scene, this.camera));

    // Half-resolution bloom tuned for warm cozy jewel radiance without glare
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.40,
      0.48,
      0.76
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  private getIdealCameraPose(width: number, height: number) {
    const aspect = width / Math.max(height, 1);
    const dist =
      aspect < 0.9
        ? THREE.MathUtils.clamp(6.9 / Math.max(aspect, 0.45), 9.0, 12.8)
        : 8.8;

    const targetY = aspect < 0.9 ? 0.34 : 0.42;
    const camY = aspect < 0.9 ? 1.25 : 1.38;

    return {
      pos: new THREE.Vector3(0, camY, dist),
      target: new THREE.Vector3(0, targetY, 0),
    };
  }

  private applyCameraFraming(immediate: boolean) {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const { pos, target } = this.getIdealCameraPose(width, height);

    if (immediate) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.isResettingCamera = false;
    } else {
      this.resetTargetPos.copy(pos);
      this.resetLookAt.copy(target);
      this.isResettingCamera = true;
    }
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private notifyGestureOnce() {
    if (!this.hasNotifiedGesture) {
      this.hasNotifiedGesture = true;
      this.callbacks.onFirstGesture?.();
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.isResettingCamera = false;
    this.activePointers.add(e.pointerId);
    this.maxPointersInGesture = Math.max(this.maxPointersInGesture, this.activePointers.size);
    this.notifyGestureOnce();

    if (this.activePointers.size === 1) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.pointerDownTime = performance.now();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const wasSingleTouch = this.maxPointersInGesture === 1;
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) this.maxPointersInGesture = 0;
    if (!wasSingleTouch) return;

    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    const elapsed = performance.now() - this.pointerDownTime;

    if (dist < 12 && elapsed < 320) {
      this.handleTap(e.clientX, e.clientY);
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) this.maxPointersInGesture = 0;
  };

  private handleTap(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactableMeshes, false);
    if (hits.length === 0) return;

    const specificHit =
      hits.find((h) => h.object.userData?.interactable !== 'tree') || hits[0];
    const kind = specificHit.object.userData?.interactable as TapTargetType | undefined;
    const worldPos = specificHit.point.clone();

    if (kind === 'star') {
      this.triggerStarWave();
      this.callbacks.onTapTarget?.('star');
      return;
    }

    if (kind === 'ornament') {
      const idx = specificHit.object.userData.ornamentIndex as number;
      const orn = this.ornaments[idx];
      if (orn) {
        orn.pulse = 1.0;
        orn.mesh.getWorldPosition(worldPos);
      }
      this.spawnSparkleBurst(worldPos, 42, false);
      this.callbacks.onTapTarget?.('ornament');
      return;
    }

    if (kind === 'gift') {
      const gIdx = specificHit.object.userData.giftIndex as number;
      const gift = this.gifts[gIdx];
      if (gift) {
        gift.jumpTime = 0;
        gift.group.getWorldPosition(worldPos);
        worldPos.y += 0.28;
      }
      this.spawnSparkleBurst(worldPos, 40, false);
      this.callbacks.onTapTarget?.('gift');
      return;
    }

    if (kind === 'tree') {
      this.spawnSparkleBurst(worldPos, 38, false);
      this.callbacks.onTapTarget?.('tree');
    }
  }

  public triggerStarWave() {
    this.waveProgress = 0.0;
    this.starSpinBoost = 11.5;
    const starWorld = new THREE.Vector3();
    this.starGroup.getWorldPosition(starWorld);
    this.spawnSparkleBurst(starWorld, 76, true);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.isPaused = true;
  };

  private onContextRestored = () => {
    this.isPaused = false;
    this.clock.getDelta();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.isPaused = true;
    } else {
      this.isPaused = false;
      this.clock.getDelta();
    }
  };

  private handleResize() {
    if (this.isDisposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const dpr = this.getEffectiveDpr();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(width * 0.5)),
      Math.max(1, Math.floor(height * 0.5))
    );

    this.foliageUniforms.uPixelRatio.value = dpr;
    this.ribbonUniforms.uPixelRatio.value = dpr;
    this.bokehUniforms.uPixelRatio.value = dpr;
    this.snowUniforms.uPixelRatio.value = dpr;
    (this.burstPoints.material as THREE.ShaderMaterial).uniforms.uPixelRatio.value = dpr;
  }

  public setTheme(themeId: ThemeId) {
    this.currentTheme = THEMES[themeId];
  }

  public setRenderMode(mode: TreeRenderMode) {
    this.renderMode = mode;
  }

  public setSnowLevel(level: SnowLevel) {
    if (level === 'off') this.snowTargetDensity = 0.0;
    else if (level === 'normal') this.snowTargetDensity = 0.58;
    else this.snowTargetDensity = 1.0;
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotateEnabled = enabled;
    this.controls.autoRotate = enabled;
  }

  public resetCamera() {
    this.applyCameraFraming(false);
  }

  private updateThemeTransitions(dt: number) {
    const lerpSpeed = Math.min(1, dt * 4.4);
    const theme = this.currentTheme;

    // Sky & Fog
    (this.skyUniforms.uSkyTop.value as THREE.Color).lerp(this.tmpColorA.set(theme.skyTop), lerpSpeed);
    (this.skyUniforms.uSkyBottom.value as THREE.Color).lerp(this.tmpColorA.set(theme.skyBottom), lerpSpeed);
    (this.skyUniforms.uAuroraColor.value as THREE.Color).lerp(this.tmpColorA.set(theme.foliageSecondary), lerpSpeed);
    (this.skyUniforms.uAuroraAccent.value as THREE.Color).lerp(this.tmpColorA.set(theme.ribbonColor), lerpSpeed);
    this.skyUniforms.uAuroraStrength.value = THREE.MathUtils.lerp(
      this.skyUniforms.uAuroraStrength.value,
      theme.id === 'aurora' ? 0.42 : 0.18,
      lerpSpeed
    );

    (this.scene.fog as THREE.FogExp2).color.lerp(this.tmpColorA.set(theme.fogColor), lerpSpeed);

    // Snow floor glow
    (this.groundUniforms.uGlowColor.value as THREE.Color).lerp(this.tmpColorA.set(theme.pointLightColor), lerpSpeed);
    (this.groundUniforms.uAccentColor.value as THREE.Color).lerp(this.tmpColorA.set(theme.ribbonColor), lerpSpeed);
    (this.groundUniforms.uFogColor.value as THREE.Color).lerp(this.tmpColorA.set(theme.fogColor), lerpSpeed);

    // Hybrid 3D vs Pure Holographic Particle Tree transition
    const targetModeMix = this.renderMode === 'particles' ? 1.0 : 0.0;
    this.particleModeMix = THREE.MathUtils.lerp(
      this.particleModeMix,
      targetModeMix,
      Math.min(1, dt * 5.0)
    );
    this.foliageUniforms.uParticleModeMix.value = this.particleModeMix;

    const solidOpacity = 1.0 - this.particleModeMix;
    this.solidTreeGroup.visible = solidOpacity > 0.02;
    this.solidTreeGroup.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.88, this.particleModeMix));

    for (const mat of this.boughMaterials) {
      mat.opacity = solidOpacity;
      mat.color.lerp(this.tmpColorA.set(theme.pineMid), lerpSpeed);
      mat.emissive.lerp(this.tmpColorA.set(theme.pineEmissive), lerpSpeed);
    }
    this.sprigMat.opacity = solidOpacity;
    this.sprigMat.color.lerp(this.tmpColorA.set(theme.pineMid), lerpSpeed);
    this.sprigMat.emissive.lerp(this.tmpColorA.set(theme.pineEmissive), lerpSpeed);
    this.snowTuftMat.opacity = solidOpacity;
    this.snowTuftMat.color.lerp(this.tmpColorA.set(theme.pineFrost), lerpSpeed);

    this.skirtMat.opacity = solidOpacity;
    this.skirtMat.color.lerp(this.tmpColorA.set(theme.skirtColor), lerpSpeed);

    // Garlands, beads & bows
    this.garlandRibbonMat.color.lerp(this.tmpColorA.set(theme.garlandMetal), lerpSpeed);
    this.garlandRibbonMat.emissive.lerp(this.tmpColorA.set(theme.garlandEmissive), lerpSpeed);
    this.beadGarlandMat.color.lerp(this.tmpColorA.set(theme.garlandMetal), lerpSpeed);
    this.beadGarlandMat.emissive.lerp(this.tmpColorA.set(theme.garlandEmissive), lerpSpeed);
    this.bowMat.color.lerp(this.tmpColorA.set(theme.bowColor), lerpSpeed);
    this.bowMat.emissive.lerp(this.tmpColorA.set(theme.bowColor), lerpSpeed);

    // Particles & Bokeh
    (this.foliageUniforms.uPrimaryColor.value as THREE.Color).lerp(
      this.tmpColorA.set(theme.foliagePrimary),
      lerpSpeed
    );
    (this.foliageUniforms.uSecondaryColor.value as THREE.Color).lerp(
      this.tmpColorA.set(theme.foliageSecondary),
      lerpSpeed
    );
    this.foliageUniforms.uFestivalMix.value = THREE.MathUtils.lerp(
      this.foliageUniforms.uFestivalMix.value,
      theme.id === 'festival' ? 1.0 : 0.0,
      lerpSpeed
    );
    (this.ribbonUniforms.uRibbonColor.value as THREE.Color).lerp(
      this.tmpColorA.set(theme.ribbonColor),
      lerpSpeed
    );
    (this.bokehUniforms.uPrimaryColor.value as THREE.Color).lerp(
      this.tmpColorA.set(theme.foliagePrimary),
      lerpSpeed
    );
    (this.bokehUniforms.uSecondaryColor.value as THREE.Color).lerp(
      this.tmpColorA.set(theme.ribbonColor),
      lerpSpeed
    );

    // Bulb palette lerp
    for (let i = 0; i < 5; i++) {
      this.tmpBulbPalette[i].lerp(this.tmpColorA.set(theme.bulbColors[i]), lerpSpeed);
    }

    // Top Star & Lights
    this.starMat.color.lerp(this.tmpColorA.set(theme.starColor), lerpSpeed);
    this.starMat.emissive.lerp(this.tmpColorA.set(theme.starGlow), lerpSpeed);
    this.starHalo.material.color.lerp(this.tmpColorA.set(theme.starGlow), lerpSpeed);
    this.starLight.color.lerp(this.tmpColorA.set(theme.starGlow), lerpSpeed);
    this.treeWarmLight.color.lerp(this.tmpColorA.set(theme.pointLightColor), lerpSpeed);
    this.treeBottomLight.color.lerp(this.tmpColorA.set(theme.pointLightColor), lerpSpeed);

    // Snow density
    this.snowUniforms.uSnowDensity.value = THREE.MathUtils.lerp(
      this.snowUniforms.uSnowDensity.value,
      this.snowTargetDensity,
      Math.min(1, dt * 3.5)
    );
  }

  private updateFairyBulbs(elapsed: number) {
    const count = this.fairyBulbsMeta.length;
    for (let i = 0; i < count; i++) {
      const b = this.fairyBulbsMeta[i];
      // Graceful spiral chasing twinkle across physical 3D bulbs
      const spiral = 0.5 + 0.5 * Math.sin(elapsed * 2.6 - b.heightNorm * 10.0 + b.angle * 2.0);
      const individual = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + b.phase);

      let waveBoost = 0;
      if (this.waveProgress >= 0) {
        const dist = Math.abs(1.0 - b.heightNorm - this.waveProgress);
        if (dist < 0.24) {
          waveBoost = (1.0 - dist / 0.24) * 1.45;
        }
      }

      const luminance = 0.48 + (spiral * 0.4 + individual * 0.4) + waveBoost * 0.85;
      this.tmpColorA.copy(this.tmpBulbPalette[b.colorIndex]).multiplyScalar(luminance);
      this.fairyBulbsMesh.setColorAt(i, this.tmpColorA);
    }
    if (this.fairyBulbsMesh.instanceColor) {
      this.fairyBulbsMesh.instanceColor.needsUpdate = true;
    }
  }

  private animate = () => {
    if (this.isDisposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);
    if (this.isPaused) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.skyUniforms.uTime.value = elapsed;
    this.foliageUniforms.uTime.value = elapsed;
    this.ribbonUniforms.uTime.value = elapsed;
    this.bokehUniforms.uTime.value = elapsed;
    this.snowUniforms.uTime.value = elapsed;
    this.groundUniforms.uTime.value = elapsed;

    if (this.waveProgress >= 0) {
      this.waveProgress += dt * 0.92;
      if (this.waveProgress > 1.42) this.waveProgress = -1;
    }
    this.foliageUniforms.uWaveProgress.value = this.waveProgress;
    this.ribbonUniforms.uWaveProgress.value = this.waveProgress;

    // Dual-layer Bethlehem star majestic spin & celestial halo shimmer
    this.starSpinBoost = THREE.MathUtils.lerp(this.starSpinBoost, 0, Math.min(1, dt * 3.0));
    this.starMainMesh.rotation.y += dt * (0.72 + this.starSpinBoost);
    this.starInnerMesh.rotation.y -= dt * (1.1 + this.starSpinBoost * 0.6);
    this.starRingMesh.rotation.y += dt * 0.45;
    this.starRingMesh.rotation.x = Math.sin(elapsed * 0.9) * 0.28;

    const haloScale =
      2.25 + Math.sin(elapsed * 2.6) * 0.18 + (this.waveProgress >= 0 ? 0.55 : 0);
    this.starHalo.scale.set(haloScale, haloScale, 1);

    // Subtle flicker on base glass lanterns
    for (let i = 0; i < this.lanternFlames.length; i++) {
      const f = 0.9 + 0.16 * Math.sin(elapsed * 7.5 + i * 2.3);
      this.lanternFlames[i].scale.set(0.85 * f, 1.35 * f, 0.85 * f);
    }

    // Ornaments theme lerp & tap spring bounce
    const colorLerp = Math.min(1, dt * 4.4);
    for (const orn of this.ornaments) {
      if (orn.mat) {
        const targetHex = this.currentTheme.ornamentColors[orn.colorIndex];
        orn.mat.color.lerp(this.tmpColorA.set(targetHex), colorLerp);
        orn.mat.emissive.lerp(this.tmpColorA.set(targetHex), colorLerp);
      }

      if (orn.pulse > 0.002) {
        orn.pulse = Math.max(0, orn.pulse - dt * 2.3);
        const bounce = 1.0 + Math.sin(orn.pulse * Math.PI * 3.0) * 0.46 * orn.pulse;
        orn.mesh.scale.setScalar(orn.baseScale * bounce);
        if (orn.mat) orn.mat.emissiveIntensity = 0.22 + orn.pulse * 1.4;
      } else {
        orn.mesh.scale.setScalar(orn.baseScale);
        if (orn.mat) {
          orn.mat.emissiveIntensity = 0.2 + 0.1 * Math.sin(elapsed * 2.4 + orn.phase);
        }
      }
    }

    // Gift boxes tap hop
    for (const gift of this.gifts) {
      if (gift.jumpTime >= 0) {
        gift.jumpTime += dt * 2.6;
        if (gift.jumpTime >= 1.0) {
          gift.jumpTime = -1;
          gift.group.position.y = gift.baseY;
          gift.group.rotation.z = 0;
        } else {
          const arc = Math.sin(gift.jumpTime * Math.PI);
          gift.group.position.y = gift.baseY + arc * 0.38;
          gift.group.rotation.z = Math.sin(gift.jumpTime * Math.PI * 2) * 0.15;
        }
      }
    }

    this.updateThemeTransitions(dt);
    this.updateFairyBulbs(elapsed);
    this.updateBurstParticles(dt);

    if (this.isResettingCamera) {
      const camLerp = Math.min(1, dt * 5.5);
      this.camera.position.lerp(this.resetTargetPos, camLerp);
      this.controls.target.lerp(this.resetLookAt, camLerp);
      if (
        this.camera.position.distanceToSquared(this.resetTargetPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.resetLookAt) < 0.002
      ) {
        this.isResettingCamera = false;
      }
    }

    this.controls.update();
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -1.4, 1.4);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -1.9, 2.95);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -1.4, 1.4);
    this.composer.render();
  };

  public dispose() {
    this.isDisposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerCancel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver.disconnect();

    this.controls.dispose();
    this.composer.dispose();
    this.envMap.dispose();
    this.starburstTexture.dispose();
    this.candyCaneTexture.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
