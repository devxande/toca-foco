// Copyright (c) 2026 Toca Foco / DevXande. All rights reserved.
// Visual/audio/copy assets in this file are governed by ASSET-LICENSE.md (not MIT).

import * as THREE from '../node_modules/three/build/three.module.js';
import {
  computeStudyRoomChoreography,
  resolveVisibleGuests,
  GUEST_GESTURES,
  hashString,
  mulberry32,
} from './study-sync.js';
import {
  createToonGradientMap,
  createWoodFloorTexture,
  createWallpaperTexture,
  createWainscotTexture,
  createRugTexture,
  createBotanicalRugTexture,
  createStarlightRugTexture,
  createQuiltTexture,
  createSofaTexture,
  createPosterTexture,
  createFujiPosterTexture,
  createCatPosterTexture,
  createLaptopScreenTexture,
} from './textures3d.js';

export function resolveAutoMood3D(date = new Date()) {
  const h = date.getHours();
  if (h >= 6 && h <= 15) return 'morning';
  if (h >= 16 && h <= 18) return 'sunset';
  return 'night';
}

const MOOD_CONFIGS = {
  morning: {
    bg: 0xf4e4a9,
    outline: 0x2a1a14,
    sky: 0x99d4f7,
    celestial: 0xfff0a3,
    hemiSky: 0xfff8e8,
    hemiGround: 0xa1765c,
    hemiInt: 1.12,
    sunColor: 0xffecc4,
    sunInt: 2.15,
    sunPos: [-9.5, 7.6, -0.8],
    fillColor: 0xd0ebff,
    fillInt: 0.48,
    lampInt: 0.0,
    laptopInt: 0.15,
    fairyEmissive: 0.0,
    lampEmissive: 0.1,
    lanternEmissive: 0.0,
    sunbeamColor: 0xfff0be,
    sunbeamOpacity: 0.085,
    rain: false,
  },
  sunset: {
    bg: 0xd9947e,
    outline: 0x261416,
    sky: 0xe67c73,
    celestial: 0xffcf70,
    hemiSky: 0xffcaa3,
    hemiGround: 0x633b4a,
    hemiInt: 0.9,
    sunColor: 0xff9f5c,
    sunInt: 2.2,
    sunPos: [-10.5, 5.1, -1.0],
    fillColor: 0xa67ec2,
    fillInt: 0.42,
    lampInt: 2.3,
    laptopInt: 0.65,
    fairyEmissive: 1.15,
    lampEmissive: 1.4,
    lanternEmissive: 1.2,
    sunbeamColor: 0xffae73,
    sunbeamOpacity: 0.095,
    rain: false,
  },
  night: {
    bg: 0x171529,
    outline: 0x0e0a16,
    sky: 0x19234a,
    celestial: 0xfff2c7,
    hemiSky: 0x586ab0,
    hemiGround: 0x211730,
    hemiInt: 0.66,
    sunColor: 0x7d99ed,
    sunInt: 0.88,
    sunPos: [-9.0, 7.0, -0.8],
    fillColor: 0x4b558c,
    fillInt: 0.34,
    lampInt: 3.5,
    laptopInt: 1.3,
    fairyEmissive: 1.65,
    lampEmissive: 2.0,
    lanternEmissive: 1.7,
    sunbeamColor: 0x9cb4ff,
    sunbeamOpacity: 0.0,
    rain: false,
  },
  rainy: {
    bg: 0x1b2636,
    outline: 0x0e131c,
    sky: 0x2b3e54,
    celestial: 0x9bb5cf,
    hemiSky: 0x6883a3,
    hemiGround: 0x1f202e,
    hemiInt: 0.7,
    sunColor: 0x8caed1,
    sunInt: 0.68,
    sunPos: [-8.5, 7.5, -0.8],
    fillColor: 0x526c8a,
    fillInt: 0.38,
    lampInt: 3.6,
    laptopInt: 1.3,
    fairyEmissive: 1.55,
    lampEmissive: 2.0,
    lanternEmissive: 1.65,
    sunbeamColor: 0x8caed1,
    sunbeamOpacity: 0.0,
    rain: true,
  },
};

const OUTLINE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Delicate 1px sel-out pixel-art contour shader:
 * - Outer silhouette: crisp 1px dark warm-espresso rim strictly on foreground perimeter
 * - Overlapping meshes: 1-sided closer-pixel sel-out tint (never thick 2px black bands)
 * - Interior creases: 2-neighbor (Down + Left) check with warm highlight on convex top rims
 */
const OUTLINE_FRAGMENT_SHADER = `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 uResolution;
  uniform vec3 uOutlineColor;
  uniform vec3 uBgColor;

  varying vec2 vUv;

  void main() {
    vec2 texel = 1.0 / uResolution;
    float d0 = texture2D(tDepth, vUv).r;
    vec4 base = texture2D(tColor, vUv);

    if (d0 >= 0.9999) {
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.16;
      vec3 bgOut = mix(uBgColor * vig, base.rgb, clamp(base.a, 0.0, 1.0));
      gl_FragColor = vec4(bgOut, 1.0);
      #include <colorspace_fragment>
      return;
    }

    float dU = texture2D(tDepth, vUv + vec2(0.0, texel.y)).r;
    float dD = texture2D(tDepth, vUv - vec2(0.0, texel.y)).r;
    float dL = texture2D(tDepth, vUv - vec2(texel.x, 0.0)).r;
    float dR = texture2D(tDepth, vUv + vec2(texel.x, 0.0)).r;

    bool outerSilhouette = (dU >= 0.999) || (dD >= 0.999) || (dL >= 0.999) || (dR >= 0.999);
    if (outerSilhouette) {
      vec3 rimCol = mix(base.rgb * 0.28, uOutlineColor, 0.72);
      gl_FragColor = vec4(rimCol, 1.0);
      #include <colorspace_fragment>
      return;
    }

    // One-sided depth jump: only the closer foreground pixel gets the 1px sel-out contour
    float fgJump = max(max(dU - d0, dD - d0), max(dL - d0, dR - d0));
    if (fgJump > 0.011) {
      vec3 selOut = mix(base.rgb * 0.45, uOutlineColor, 0.42);
      gl_FragColor = vec4(selOut, 1.0);
      #include <colorspace_fragment>
      return;
    }

    // Two-neighbor (Down & Left) interior crease detection -> strictly 1px wide
    vec3 n0 = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
    vec3 nD = texture2D(tNormal, vUv - vec2(0.0, texel.y)).rgb * 2.0 - 1.0;
    vec3 nL = texture2D(tNormal, vUv - vec2(texel.x, 0.0)).rgb * 2.0 - 1.0;

    bool validD = abs(dD - d0) < 0.011;
    bool validL = abs(dL - d0) < 0.011;

    float creaseD = validD ? length(n0 - nD) : 0.0;
    float creaseL = validL ? length(n0 - nL) : 0.0;
    float normalCrease = max(creaseD, creaseL);

    vec3 finalRgb = base.rgb;
    if (normalCrease > 0.58) {
      bool convexTopEdge = (n0.y > 0.55) && ((validD && nD.y < 0.45) || (validL && nL.y < 0.45));
      if (convexTopEdge) {
        finalRgb = min(base.rgb * 1.15 + vec3(0.022, 0.018, 0.012), vec3(1.0));
      } else {
        finalRgb = mix(base.rgb * 0.74, uOutlineColor, 0.18);
      }
    }

    gl_FragColor = vec4(finalRgb, 1.0);
    #include <colorspace_fragment>
  }
`;

const AVATAR_STATIONS = {
  desk: { x: 1.14, y: 0.56, z: -1.18, rotY: 0, seated: true },
  sofa: { x: 1.74, y: 0.49, z: 1.48, rotY: Math.PI / 2, seated: true },
  window: { x: -1.82, y: 0.57, z: -0.15, rotY: Math.PI / 2, seated: false },
  plant: { x: -1.58, y: 0.57, z: -1.78, rotY: Math.PI / 4, seated: false },
  stretch: { x: 0.48, y: 0.57, z: 0.48, rotY: -Math.PI / 4, seated: false },
  bed: { x: -1.25, y: 0.49, z: 1.56, rotY: -Math.PI / 2, seated: true },
};

const IDLE_STATION_KEYS = ['sofa', 'window', 'plant', 'stretch', 'bed'];
const HUB_POS = { x: 0.42, y: 0.57, z: 0.32 };
const DESK_EXIT_POS = { x: 0.56, y: 0.57, z: -1.12 };
const SOFA_EXIT_POS = { x: 1.32, y: 0.57, z: 1.48 };
const BED_EXIT_POS = { x: -0.68, y: 0.57, z: 1.56 };
const NORTH_ENTRY_PASS = { x: 0.54, y: 0.57, z: -1.48 };
const NORTH_PASS = { x: -0.25, y: 0.57, z: -1.78 };
const SW_PASS = { x: -0.95, y: 0.57, z: 0.85 };

const CAT_PUFF_POS = { x: -0.38, y: 0.32, z: -0.58 };
const CAT_RUG_POS = { x: -0.82, y: 0.06, z: 0.35 };
const DOG_REST_POS = { x: -0.42, y: 0.06, z: 1.08 };
const DOG_PLAY_POS = { x: 0.18, y: 0.06, z: 0.72 };

const PRIMARY_AVATAR_PALETTE = {
  hoodie: 0x5c918e,
  hoodieShade: 0x477372,
  skin: 0xf4c7a8,
  hair: 0x52363b,
  headphone: 0xdb765a,
  pants: 0x394059,
};

const GUEST_AVATAR_PALETTES = [
  { hoodie: 0xc96b5c, hoodieShade: 0xa14e41, skin: 0xf2c2a2, hair: 0x38282c, headphone: 0xebc063, pants: 0x363b4d },
  { hoodie: 0x6f7eb8, hoodieShade: 0x536194, skin: 0xe3ac89, hair: 0x2a1f24, headphone: 0xf2a0a8, pants: 0x2d3245 },
  { hoodie: 0xb88b54, hoodieShade: 0x916a3c, skin: 0xf6cfb5, hair: 0x6b4331, headphone: 0x6ab89b, pants: 0x43394a },
  { hoodie: 0x8f6b99, hoodieShade: 0x6e4e78, skin: 0xd99e7c, hair: 0x241d29, headphone: 0xf2d179, pants: 0x31384a },
  { hoodie: 0x63996c, hoodieShade: 0x497852, skin: 0xf4c7a8, hair: 0x7d4c34, headphone: 0xe8836b, pants: 0x3b4054 },
  { hoodie: 0xd48394, hoodieShade: 0xa86070, skin: 0xf5ccb0, hair: 0x47333d, headphone: 0x7ec2d4, pants: 0x373c4f },
  { hoodie: 0x5d8ba8, hoodieShade: 0x446b85, skin: 0xc98a67, hair: 0x21191e, headphone: 0xf0a868, pants: 0x2f3447 },
];

export const MAX_VISIBLE_GUEST_AVATARS = 12;

const STUDY_GUEST_STATIONS = [
  { id: 'sofa_n', groupKey: 'sofa', exitPos: SOFA_EXIT_POS, x: 1.74, y: 0.49, z: 1.12, rotY: Math.PI / 2, seated: true, focusProp: 'laptop' },
  { id: 'bed_edge', groupKey: 'bed', exitPos: BED_EXIT_POS, x: -1.15, y: 0.49, z: 1.56, rotY: -Math.PI / 2, seated: true, focusProp: 'laptop' },
  { id: 'sofa_s', groupKey: 'sofa', exitPos: SOFA_EXIT_POS, x: 1.74, y: 0.49, z: 1.84, rotY: Math.PI / 2, seated: true, focusProp: 'laptop' },
  { id: 'window', groupKey: 'window', exitPos: SW_PASS, x: -1.88, y: 0.57, z: -0.25, rotY: -Math.PI / 3, seated: false, focusProp: 'book' },
  { id: 'desk_side', groupKey: 'desk_side', exitPos: DESK_EXIT_POS, x: 2.18, y: 0.57, z: -1.15, rotY: 0.25, seated: false, focusProp: 'book' },
  { id: 'rug', groupKey: 'stretch', exitPos: HUB_POS, x: 0.48, y: 0.57, z: 0.22, rotY: -Math.PI / 4, seated: false, focusProp: 'book' },
  { id: 'plant', groupKey: 'plant', exitPos: NORTH_PASS, x: -1.58, y: 0.57, z: -1.72, rotY: -Math.PI * 0.75, seated: false, focusProp: 'book' },
];

const OVERFLOW_FLOOR_SPOTS = [
  { id: 'overflow_0', groupKey: 'overflow_0', exitPos: HUB_POS, x: -0.35, y: 0.57, z: 0.35, rotY: 0.4, seated: false, focusProp: 'book' },
  { id: 'overflow_1', groupKey: 'overflow_1', exitPos: HUB_POS, x: 0.18, y: 0.57, z: 0.88, rotY: 2.7, seated: false, focusProp: 'book' },
  { id: 'overflow_2', groupKey: 'overflow_2', exitPos: HUB_POS, x: -0.85, y: 0.57, z: 0.12, rotY: 1.2, seated: false, focusProp: 'book' },
  { id: 'overflow_3', groupKey: 'overflow_3', exitPos: HUB_POS, x: 0.85, y: 0.57, z: -0.35, rotY: -1.1, seated: false, focusProp: 'book' },
  { id: 'overflow_4', groupKey: 'overflow_4', exitPos: HUB_POS, x: -0.25, y: 0.57, z: -0.78, rotY: 0.1, seated: false, focusProp: 'book' },
  { id: 'overflow_5', groupKey: 'overflow_5', exitPos: HUB_POS, x: 0.62, y: 0.57, z: 0.95, rotY: -2.4, seated: false, focusProp: 'book' },
  { id: 'overflow_6', groupKey: 'overflow_6', exitPos: HUB_POS, x: -1.15, y: 0.57, z: -0.58, rotY: 0.9, seated: false, focusProp: 'book' },
  { id: 'overflow_7', groupKey: 'overflow_7', exitPos: HUB_POS, x: 1.05, y: 0.57, z: 0.32, rotY: -1.6, seated: false, focusProp: 'book' },
];

function pickGuestPalette(userId) {
  const str = String(userId || 'guest');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash * 31) + str.charCodeAt(i)) >>> 0;
  }
  return GUEST_AVATAR_PALETTES[hash % GUEST_AVATAR_PALETTES.length];
}

function normalizeAngleDiff(target, current) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class RoomScene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.moodSetting = 'auto';
    this.weatherCondition = 'clear';
    this.seasonKey = 'summer';
    this.reducedMotion = false;
    this.activeRain = false;
    this.activeSnow = false;
    this.activeCloudy = false;
    this.activeFairyEmissive = 0;
    this.pixelMode = true;
    this.audioPlaying = false;
    this.isFocusing = false;
    this.avatarPose = 'sofa';
    this.walkTargetPose = 'sofa';
    this.walkQueue = [];
    this.walkCycle = 0;
    this.idleSwitchTimer = 26;
    this.lastElapsedSec = null;
    this.catState = { stage: 1, mood: 'happy' };
    this.catMode = 'puff';
    this.catSwitchTimer = 30;
    this.plantState = { stage: 1, wilted: false };
    this.dogState = { unlocked: false, stage: 1, mood: 'happy' };
    this.dogMode = 'rest';
    this.dogSwitchTimer = 24;
    this.studyRoomMode = false;
    this.studyRoomCode = '';
    this.studyClockOffsetMs = 0;
    this.studyHostId = '';
    this.lastStudySlotKey = '';
    this.lastStudyTimeSlot = -1;
    this.primaryAvatarLabel = null;
    this.guestAvatars = [];
    this.guestSignature = '';
    this.hiddenGuestCount = 0;
    this.equippedDecor = {
      rug: 'rug_classic',
      poster: 'poster_coffee',
      lamp: 'lamp_classic',
      lights: 'lights_warm',
      shelf: 'shelf_classic',
      pillow: 'pillow_classic',
    };
    this.displayWidth = 640;
    this.displayHeight = 360;

    this.targetYaw = 0;
    this.targetPitch = 0;
    this.currentYaw = 0;
    this.currentPitch = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;

    this.initRenderer();
    this.initScene();
    this.initPostPass();
    this.buildDiorama();
    this.applyMoodConfig();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'low-power',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(1);
  }

  initScene() {
    this.scene = new THREE.Scene();

    const aspect = 16 / 9;
    this.frustumSize = 6.9;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.1,
      40
    );
    this.lookTarget = new THREE.Vector3(0, 1.48, 0);
    this.updateCameraTransform();

    this.hemiLight = new THREE.HemisphereLight(0xfff8e8, 0xa1765c, 1.1);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffecc4, 2.15);
    this.sunLight.position.set(-9.5, 7.6, -0.8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 26;
    this.sunLight.shadow.camera.left = -5.2;
    this.sunLight.shadow.camera.right = 5.2;
    this.sunLight.shadow.camera.top = 5.2;
    this.sunLight.shadow.camera.bottom = -5.2;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xd0ebff, 0.45);
    this.fillLight.position.set(7, 6, 8);
    this.scene.add(this.fillLight);

    this.lampLight = new THREE.PointLight(0xffb85c, 0, 5.5, 1.5);
    this.lampLight.position.set(2.14, 1.58, -2.22);
    this.scene.add(this.lampLight);

    this.laptopLight = new THREE.PointLight(0x63e8ff, 0.2, 2.5, 1.8);
    this.laptopLight.position.set(1.14, 1.38, -2.05);
    this.scene.add(this.laptopLight);
  }

  initPostPass() {
    this.normalMaterial = new THREE.MeshNormalMaterial();

    const makeTarget = (w, h, withDepth) => {
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false,
      });
      if (withDepth) {
        rt.depthTexture = new THREE.DepthTexture(w, h);
        rt.depthTexture.format = THREE.DepthFormat;
        rt.depthTexture.type = THREE.UnsignedIntType;
      }
      return rt;
    };

    const { w, h } = this.getRenderResolution();
    this.colorTarget = makeTarget(w, h, true);
    this.normalTarget = makeTarget(w, h, false);

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postUniforms = {
      tColor: { value: this.colorTarget.texture },
      tDepth: { value: this.colorTarget.depthTexture },
      tNormal: { value: this.normalTarget.texture },
      uResolution: { value: new THREE.Vector2(w, h) },
      uOutlineColor: { value: new THREE.Color(0x2a1a14) },
      uBgColor: { value: new THREE.Color(0xf4e4a9) },
    };

    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.postUniforms,
        vertexShader: OUTLINE_VERTEX_SHADER,
        fragmentShader: OUTLINE_FRAGMENT_SHADER,
        depthWrite: false,
        depthTest: false,
      })
    );
    this.postScene.add(quad);
    this.renderer.setSize(w, h, false);
  }

  getRenderResolution() {
    if (this.pixelMode) {
      return { w: 320, h: 180 };
    }
    return {
      w: Math.max(320, Math.round(this.displayWidth)),
      h: Math.max(180, Math.round(this.displayHeight)),
    };
  }

  resizeTargets() {
    const { w, h } = this.getRenderResolution();
    this.colorTarget.setSize(w, h);
    this.normalTarget.setSize(w, h);
    this.postUniforms.uResolution.value.set(w, h);
    this.renderer.setSize(w, h, false);

    const aspect = w / h;
    this.camera.left = (-this.frustumSize * aspect) / 2;
    this.camera.right = (this.frustumSize * aspect) / 2;
    this.camera.top = this.frustumSize / 2;
    this.camera.bottom = -this.frustumSize / 2;
    this.camera.updateProjectionMatrix();
  }

  setSize(w, h) {
    this.displayWidth = w;
    this.displayHeight = h;
    if (!this.pixelMode) {
      this.resizeTargets();
    }
  }

  setPixelMode(enabled) {
    this.pixelMode = Boolean(enabled);
    this.resizeTargets();
  }

  setMood(mood) {
    this.moodSetting = mood;
    this.applyMoodConfig();
  }

  setWeather(condition) {
    const valid = new Set(['clear', 'cloudy', 'rain', 'snow']);
    this.weatherCondition = valid.has(condition) ? condition : 'clear';
    this.applyMoodConfig();
  }

  setSeason(season) {
    const valid = new Set(['spring', 'summer', 'autumn', 'winter']);
    this.seasonKey = valid.has(season) ? season : 'summer';
    this.applySeasonVisuals();
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  setAudioPlaying(playing) {
    this.audioPlaying = Boolean(playing);
  }

  setParallax(nx, ny) {
    this.parallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    this.parallaxY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  addOrbit(dx, dy) {
    this.targetYaw = THREE.MathUtils.clamp(this.targetYaw - dx * 0.008, -0.52, 0.52);
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.005, -0.22, 0.22);
  }

  resetOrbit() {
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  getActiveMoodKey() {
    if (this.moodSetting === 'auto') {
      return resolveAutoMood3D(new Date());
    }
    return MOOD_CONFIGS[this.moodSetting] ? this.moodSetting : 'night';
  }

  toonMat(opts) {
    return new THREE.MeshToonMaterial({
      gradientMap: this.gradMap,
      ...opts,
    });
  }

  addBox(parent, w, h, d, mat, x, y, z, shadow = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  buildDiorama() {
    this.gradMap = createToonGradientMap();
    this.roomGroup = new THREE.Group();
    this.scene.add(this.roomGroup);

    // Floating void shadow receiver beneath diorama (hidden during normal pass)
    this.shadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.ShadowMaterial({ color: 0x1a0f0c, opacity: 0.22, depthWrite: false })
    );
    this.shadowFloor.rotation.x = -Math.PI / 2;
    this.shadowFloor.position.set(1.1, -0.5, 0.4);
    this.shadowFloor.receiveShadow = true;
    this.scene.add(this.shadowFloor);

    const floorTex = createWoodFloorTexture();
    const wallTex = createWallpaperTexture();
    const wainscotTex = createWainscotTexture();
    const rugTex = createRugTexture();
    const quiltTex = createQuiltTexture();
    const sofaTex = createSofaTexture();
    const posterTex = createPosterTexture();
    const laptopTex = createLaptopScreenTexture();
    this.laptopTex = laptopTex;

    this.textures = {
      rug_classic: rugTex,
      rug_botanical: createBotanicalRugTexture(),
      rug_starlight: createStarlightRugTexture(),
      poster_coffee: posterTex,
      poster_fuji: createFujiPosterTexture(),
      poster_cat: createCatPosterTexture(),
    };

    const shellMat = this.toonMat({ color: 0x3b241c });
    const trimMat = this.toonMat({ color: 0x5c3726 });
    const woodMidMat = this.toonMat({ color: 0x9e633b });
    const woodLightMat = this.toonMat({ color: 0xc48858 });
    const brassMat = this.toonMat({ color: 0xebc063 });
    const floorMat = this.toonMat({ map: floorTex });
    const wallMat = this.toonMat({ map: wallTex });
    const wainscotMat = this.toonMat({ map: wainscotTex });

    // 1. Base & Cutaway Shell
    this.addBox(this.roomGroup, 6.4, 0.34, 6.4, shellMat, 0, -0.17, 0);
    this.addBox(this.roomGroup, 6.0, 0.04, 6.0, floorMat, 0.1, 0.02, 0.1);

    // 2. Right Back Wall (z = -3.0)
    this.addBox(this.roomGroup, 6.4, 3.65, 0.24, shellMat, 0, 1.825, -3.08);
    this.addBox(this.roomGroup, 6.0, 1.05, 0.06, wainscotMat, 0.1, 0.54, -2.93);
    this.addBox(this.roomGroup, 6.0, 0.07, 0.09, trimMat, 0.1, 1.08, -2.92);
    this.addBox(this.roomGroup, 6.0, 2.48, 0.04, wallMat, 0.1, 2.34, -2.94);

    // 3. Left Back Wall (x = -3.0) with real 3D Window Cutout
    this.addBox(this.roomGroup, 0.24, 0.95, 6.4, shellMat, -3.08, 0.475, 0);
    this.addBox(this.roomGroup, 0.24, 0.8, 6.4, shellMat, -3.08, 3.25, 0);
    this.addBox(this.roomGroup, 0.24, 1.9, 1.65, shellMat, -3.08, 1.9, -2.375);
    this.addBox(this.roomGroup, 0.24, 1.9, 1.85, shellMat, -3.08, 1.9, 2.275);

    this.addBox(this.roomGroup, 0.06, 0.95, 6.0, wainscotMat, -2.93, 0.49, 0.1);
    this.addBox(this.roomGroup, 0.09, 0.07, 1.5, trimMat, -2.92, 0.96, -2.2);
    this.addBox(this.roomGroup, 0.09, 0.07, 1.75, trimMat, -2.92, 0.96, 2.22);
    this.addBox(this.roomGroup, 0.04, 0.72, 6.0, wallMat, -2.94, 3.21, 0.1);
    this.addBox(this.roomGroup, 0.04, 1.9, 1.42, wallMat, -2.94, 1.9, -2.23);
    this.addBox(this.roomGroup, 0.04, 1.9, 1.68, wallMat, -2.94, 1.9, 2.21);

    // Window frame, mullions, sill & sheer curtains
    this.addBox(this.roomGroup, 0.34, 0.1, 3.1, woodMidMat, -2.96, 0.96, -0.1);
    this.addBox(this.roomGroup, 0.28, 0.09, 3.05, woodMidMat, -2.98, 2.84, -0.1);
    this.addBox(this.roomGroup, 0.28, 1.9, 0.09, woodMidMat, -2.98, 1.9, -1.55);
    this.addBox(this.roomGroup, 0.28, 1.9, 0.09, woodMidMat, -2.98, 1.9, 1.35);
    this.addBox(this.roomGroup, 0.1, 1.88, 0.07, trimMat, -2.98, 1.9, -0.1);
    this.addBox(this.roomGroup, 0.1, 0.06, 2.86, trimMat, -2.98, 1.95, -0.1);

    const curtainMat = this.toonMat({ color: 0xf2e6d5 });
    this.addBox(this.roomGroup, 0.14, 1.82, 0.34, curtainMat, -2.86, 1.9, -1.36);
    this.addBox(this.roomGroup, 0.14, 1.82, 0.34, curtainMat, -2.86, 1.9, 1.16);

    // Outdoor sky backdrop & celestial body
    this.skyMat = new THREE.MeshBasicMaterial({ color: 0x99d4f7 });
    this.skyPlane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.98, 2.98), this.skyMat);
    this.skyPlane.position.set(-3.26, 1.9, -0.1);
    this.skyPlane.castShadow = false;
    this.roomGroup.add(this.skyPlane);

    this.celestialMat = new THREE.MeshBasicMaterial({ color: 0xfff0a3 });
    this.celestialMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.34), this.celestialMat);
    this.celestialMesh.position.set(-3.21, 2.42, -0.65);
    this.celestialMesh.castShadow = false;
    this.roomGroup.add(this.celestialMesh);

    // 3D volumetric sunbeam planes angled through window (hidden during normal pass)
    this.sunbeamGroup = new THREE.Group();
    this.sunbeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff0be,
      transparent: true,
      opacity: 0.085,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam1 = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.65), this.sunbeamMat);
    beam1.position.set(-1.35, 1.12, -0.75);
    beam1.rotation.set(-0.35, 0.12, -0.55);
    this.sunbeamGroup.add(beam1);
    const beam2 = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.65), this.sunbeamMat);
    beam2.position.set(-1.35, 1.12, 0.58);
    beam2.rotation.set(-0.35, 0.12, -0.55);
    this.sunbeamGroup.add(beam2);
    this.roomGroup.add(this.sunbeamGroup);

    // 3D Rain streaks outside the window (transparent + depthWrite:false so they never get dark outlines)
    this.rainGroup = new THREE.Group();
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xaad4ff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.rainDrops = [];
    for (let i = 0; i < 16; i++) {
      const drop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), rainMat);
      drop.rotation.x = 0.25;
      drop.position.set(-3.16, 1.1 + (i % 4) * 0.45, -1.3 + ((i * 0.17) % 2.4));
      drop.userData.baseZ = drop.position.z;
      drop.userData.speed = 1.8 + (i % 3) * 0.45;
      drop.userData.offset = i * 0.31;
      this.rainGroup.add(drop);
      this.rainDrops.push(drop);
    }
    this.roomGroup.add(this.rainGroup);

    // 3b. Seasonal Outdoor Window Tree, Snow Sill, Clouds, Snow & Autumn Leaves
    const outdoorTrunkMat = this.toonMat({ color: 0x5c3a29 });
    this.windowCanopyMat1 = this.toonMat({ color: 0x4e9e4c });
    this.windowCanopyMat2 = this.toonMat({ color: 0x6ab85f });
    const outdoorSnowMat = this.toonMat({ color: 0xf2f7ff });

    this.windowSnowCap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 2.94), outdoorSnowMat);
    this.windowSnowCap.position.set(-3.08, 1.02, -0.1);
    this.windowSnowCap.castShadow = false;
    this.windowSnowCap.visible = false;
    this.roomGroup.add(this.windowSnowCap);

    this.windowTreeGroup = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.14), outdoorTrunkMat);
    trunk.position.set(-3.15, 1.38, 0.86);
    this.windowTreeGroup.add(trunk);
    const branch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.34), outdoorTrunkMat);
    branch.position.set(-3.15, 1.66, 0.72);
    this.windowTreeGroup.add(branch);

    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.56), this.windowCanopyMat1);
    c1.position.set(-3.14, 1.96, 0.82);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.42), this.windowCanopyMat2);
    c2.position.set(-3.15, 1.82, 0.56);
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.4), this.windowCanopyMat2);
    c3.position.set(-3.13, 2.16, 0.74);
    this.windowTreeGroup.add(c1, c2, c3);

    this.windowBlossomsGroup = new THREE.Group();
    const blossomMat1 = this.toonMat({ color: 0xffb7ce });
    const blossomMat2 = this.toonMat({ color: 0xffdce8 });
    [
      [-3.09, 2.04, 0.72, blossomMat1],
      [-3.09, 1.84, 0.52, blossomMat2],
      [-3.09, 2.22, 0.82, blossomMat1],
      [-3.09, 1.94, 0.95, blossomMat2],
    ].forEach(([bx, by, bz, mat]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.08), mat);
      b.position.set(bx, by, bz);
      this.windowBlossomsGroup.add(b);
    });
    this.windowBlossomsGroup.visible = false;
    this.windowTreeGroup.add(this.windowBlossomsGroup);

    this.windowTreeSnowGroup = new THREE.Group();
    const ts1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.54), outdoorSnowMat);
    ts1.position.set(-3.14, 2.2, 0.82);
    const ts2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.42), outdoorSnowMat);
    ts2.position.set(-3.15, 2.01, 0.56);
    const ts3 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.38), outdoorSnowMat);
    ts3.position.set(-3.13, 2.34, 0.74);
    this.windowTreeSnowGroup.add(ts1, ts2, ts3);
    this.windowTreeSnowGroup.visible = false;
    this.windowTreeGroup.add(this.windowTreeSnowGroup);
    this.roomGroup.add(this.windowTreeGroup);

    // Drifting outdoor 3D clouds (hidden during normal pass)
    this.cloudGroup = new THREE.Group();
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xeaf1f8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.cloudClusters = [];
    [
      { y: 2.38, baseZ: -0.9, speed: 0.08, w: 0.62 },
      { y: 2.18, baseZ: 0.15, speed: 0.055, w: 0.72 },
      { y: 2.48, baseZ: 0.75, speed: 0.07, w: 0.52 },
    ].forEach((cfgCloud, idx) => {
      const cluster = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, cfgCloud.w), this.cloudMat);
      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, cfgCloud.w * 0.58), this.cloudMat);
      puff.position.set(0, 0.1, 0.04);
      cluster.add(base, puff);
      cluster.position.set(-3.18, cfgCloud.y, cfgCloud.baseZ);
      cluster.userData.speed = cfgCloud.speed;
      cluster.userData.phase = idx * 0.85;
      this.cloudGroup.add(cluster);
      this.cloudClusters.push(cluster);
    });
    this.cloudGroup.visible = false;
    this.roomGroup.add(this.cloudGroup);

    // 3D Falling snow particles outside window (hidden during normal pass)
    this.snowGroup = new THREE.Group();
    const snowMat = new THREE.MeshBasicMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.snowFlakes = [];
    for (let i = 0; i < 20; i++) {
      const flake = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), snowMat);
      flake.position.set(-3.14, 1.1 + (i % 5) * 0.38, -1.35 + ((i * 0.19) % 2.45));
      flake.userData.baseZ = flake.position.z;
      flake.userData.speed = 0.55 + (i % 4) * 0.14;
      flake.userData.offset = i * 0.43;
      this.snowGroup.add(flake);
      this.snowFlakes.push(flake);
    }
    this.snowGroup.visible = false;
    this.roomGroup.add(this.snowGroup);

    // Drifting autumn leaves outside window (hidden during normal pass)
    this.autumnGroup = new THREE.Group();
    const leafMatA = new THREE.MeshBasicMaterial({ color: 0xd96e34, transparent: true, opacity: 0.92, depthWrite: false });
    const leafMatB = new THREE.MeshBasicMaterial({ color: 0xe8a33c, transparent: true, opacity: 0.92, depthWrite: false });
    this.autumnLeaves = [];
    for (let i = 0; i < 10; i++) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 0.055), i % 2 === 0 ? leafMatA : leafMatB);
      leaf.position.set(-3.13, 1.2 + (i % 4) * 0.38, -1.15 + ((i * 0.27) % 2.2));
      leaf.userData.baseZ = leaf.position.z;
      leaf.userData.speed = 0.34 + (i % 3) * 0.09;
      leaf.userData.offset = i * 0.67;
      this.autumnGroup.add(leaf);
      this.autumnLeaves.push(leaf);
    }
    this.autumnGroup.visible = false;
    this.roomGroup.add(this.autumnGroup);

    // 3c. Cozy seasonal interior sill props (sitting on inner edge of window sill at y = 1.01)
    this.seasonSpringInterior = new THREE.Group();
    const budVaseMat = this.toonMat({ color: 0xf4ece1 });
    const petalPinkMat = this.toonMat({ color: 0xffa6c9 });
    const petalGoldMat = this.toonMat({ color: 0xffe07d });
    const stemMat = this.toonMat({ color: 0x5aa64e });
    this.addBox(this.seasonSpringInterior, 0.12, 0.16, 0.12, budVaseMat, -2.86, 1.09, -0.62);
    this.addBox(this.seasonSpringInterior, 0.03, 0.14, 0.03, stemMat, -2.86, 1.22, -0.62);
    this.addBox(this.seasonSpringInterior, 0.08, 0.07, 0.08, petalPinkMat, -2.86, 1.3, -0.64);
    this.addBox(this.seasonSpringInterior, 0.07, 0.06, 0.07, petalGoldMat, -2.84, 1.27, -0.57);
    this.seasonSpringInterior.visible = false;
    this.roomGroup.add(this.seasonSpringInterior);

    this.seasonSummerInterior = new THREE.Group();
    const miniPotMat = this.toonMat({ color: 0xc97049 });
    const cactusMat = this.toonMat({ color: 0x4e9e4c });
    const icedMat = this.toonMat({ color: 0x9adcf7 });
    this.addBox(this.seasonSummerInterior, 0.11, 0.1, 0.11, miniPotMat, -2.86, 1.06, -0.64);
    this.addBox(this.seasonSummerInterior, 0.07, 0.15, 0.07, cactusMat, -2.86, 1.18, -0.64);
    this.addBox(this.seasonSummerInterior, 0.08, 0.12, 0.08, icedMat, -2.85, 1.07, -0.46);
    this.seasonSummerInterior.visible = true;
    this.roomGroup.add(this.seasonSummerInterior);

    this.seasonAutumnInterior = new THREE.Group();
    const pumpkinMat = this.toonMat({ color: 0xd96b27 });
    const autumnCandleMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb347,
      emissiveIntensity: 0.9,
    });
    this.addBox(this.seasonAutumnInterior, 0.15, 0.13, 0.15, pumpkinMat, -2.86, 1.075, -0.64);
    this.addBox(this.seasonAutumnInterior, 0.04, 0.05, 0.04, stemMat, -2.86, 1.16, -0.64);
    this.addBox(this.seasonAutumnInterior, 0.08, 0.11, 0.08, autumnCandleMat, -2.85, 1.065, -0.45);
    this.seasonAutumnInterior.visible = false;
    this.roomGroup.add(this.seasonAutumnInterior);

    this.seasonWinterInterior = new THREE.Group();
    const knitMat = this.toonMat({ color: 0x9c4553 });
    const knitTrimMat = this.toonMat({ color: 0xf4eadc });
    this.addBox(this.seasonWinterInterior, 0.18, 0.06, 0.24, knitMat, -2.86, 1.04, -0.64);
    this.addBox(this.seasonWinterInterior, 0.16, 0.04, 0.2, knitTrimMat, -2.86, 1.08, -0.64);
    this.addBox(this.seasonWinterInterior, 0.08, 0.13, 0.08, autumnCandleMat, -2.85, 1.075, -0.44);
    this.seasonWinterInterior.visible = false;
    this.roomGroup.add(this.seasonWinterInterior);

    // 4. Center Woven Rug
    this.rugMat = this.toonMat({ map: rugTex });
    this.addBox(this.roomGroup, 2.85, 0.03, 2.15, this.rugMat, 0.25, 0.045, 0.42);

    // 5. Cozy Bed + Bedside Record Player Stool (front-left)
    this.buildBed(woodMidMat, woodLightMat, trimMat, brassMat, quiltTex);

    // 6. Cozy Lounge Corner: Cream Mini-Sofa & Low Coffee Table (front-right)
    this.buildLoungeCorner(woodMidMat, woodLightMat, sofaTex);

    // 7. Corner Potted Monstera
    this.buildPlant();

    // 8. Knitted Floor Puff & Autonomous Tabby Cat + Unlockable Dog
    this.buildCatNook();
    this.buildDog();

    // 9. Study Workstation & Chibi Avatar
    this.buildStudyArea(woodMidMat, woodLightMat, trimMat, brassMat, laptopTex);

    // 10. Wall Decor: Poster, Bookshelf + Vine + Lantern, Clock, Fairy Lights
    this.buildWallDecor(woodMidMat, trimMat, posterTex);
  }

  buildBed(woodMidMat, woodLightMat, trimMat, brassMat, quiltTex) {
    const bed = new THREE.Group();
    bed.position.set(-1.72, 0.04, 1.58);

    this.addBox(bed, 2.08, 0.26, 1.4, woodMidMat, 0, 0.21, 0);
    this.addBox(bed, 0.12, 0.84, 1.44, woodMidMat, -1.0, 0.44, 0);
    this.addBox(bed, 0.14, 0.1, 1.48, woodLightMat, -1.0, 0.87, 0);
    [[-0.94, -0.62], [-0.94, 0.62], [0.94, -0.62], [0.94, 0.62]].forEach(([lx, lz]) => {
      this.addBox(bed, 0.12, 0.14, 0.12, woodMidMat, lx, 0.07, lz);
    });

    const sheetMat = this.toonMat({ color: 0xf4ece0 });
    const quiltMat = this.toonMat({ map: quiltTex });
    this.addBox(bed, 1.92, 0.2, 1.28, sheetMat, 0.02, 0.42, 0);
    this.addBox(bed, 1.34, 0.23, 1.32, quiltMat, 0.32, 0.43, 0);

    const pillowMat = this.toonMat({ color: 0xfff8ec });
    this.addBox(bed, 0.4, 0.14, 0.5, pillowMat, -0.7, 0.58, -0.31);
    this.addBox(bed, 0.4, 0.14, 0.5, pillowMat, -0.7, 0.58, 0.31);

    // Bedside wooden stool with mini vinyl record player
    const stoolX = 0.24;
    const stoolZ = -1.08;
    this.addBox(bed, 0.46, 0.06, 0.46, woodLightMat, stoolX, 0.36, stoolZ);
    [[0.15, 0.15], [-0.15, 0.15], [0.15, -0.15], [-0.15, -0.15]].forEach(([dx, dz]) => {
      this.addBox(bed, 0.07, 0.34, 0.07, woodMidMat, stoolX + dx, 0.17, stoolZ + dz);
    });
    // Mini vinyl player
    this.addBox(bed, 0.32, 0.07, 0.28, trimMat, stoolX, 0.42, stoolZ);
    const vinylMat = this.toonMat({ color: 0x22202b });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 10), vinylMat);
    disc.position.set(stoolX - 0.03, 0.465, stoolZ);
    bed.add(disc);
    this.addBox(bed, 0.04, 0.03, 0.04, brassMat, stoolX - 0.03, 0.475, stoolZ, false);
    this.addBox(bed, 0.03, 0.03, 0.16, brassMat, stoolX + 0.1, 0.47, stoolZ, false);

    this.roomGroup.add(bed);
  }

  buildLoungeCorner(woodMidMat, woodLightMat, sofaTex) {
    const lounge = new THREE.Group();
    lounge.position.set(1.85, 0.04, 1.48);

    const sofaMat = this.toonMat({ map: sofaTex });
    this.pillow1Mat = this.toonMat({ color: 0xd97d64 });
    this.pillow2Mat = this.toonMat({ color: 0x7c9c82 });

    // Cute cream mini-sofa facing toward center rug (-X)
    this.addBox(lounge, 0.92, 0.26, 1.62, sofaMat, 0.08, 0.2, 0);     // seat base
    this.addBox(lounge, 0.22, 0.72, 1.64, sofaMat, 0.44, 0.44, 0);    // backrest
    this.addBox(lounge, 0.88, 0.46, 0.18, sofaMat, 0.08, 0.31, -0.74); // left armrest
    this.addBox(lounge, 0.88, 0.46, 0.18, sofaMat, 0.08, 0.31, 0.74);  // right armrest
    // Wooden sofa feet
    [[-0.3, -0.68], [-0.3, 0.68], [0.44, -0.68], [0.44, 0.68]].forEach(([fx, fz]) => {
      this.addBox(lounge, 0.1, 0.08, 0.1, woodMidMat, fx, 0.04, fz);
    });
    // Throw pillows
    const p1 = this.addBox(lounge, 0.14, 0.28, 0.34, this.pillow1Mat, 0.24, 0.44, -0.42);
    p1.rotation.z = 0.25;
    const p2 = this.addBox(lounge, 0.14, 0.26, 0.32, this.pillow2Mat, 0.24, 0.43, 0.44);
    p2.rotation.z = 0.22;

    // Low wooden coffee table in front of sofa (shifted slightly left for a clean walking corridor)
    const tblX = -1.16;
    const tblZ = 0.0;
    this.addBox(lounge, 0.68, 0.06, 0.96, woodLightMat, tblX, 0.34, tblZ);
    [[-0.26, -0.38], [-0.26, 0.38], [0.26, -0.38], [0.26, 0.38]].forEach(([tx, tz]) => {
      this.addBox(lounge, 0.07, 0.32, 0.07, woodMidMat, tblX + tx, 0.16, tblZ + tz);
    });
    // Small ceramic teapot + cup on coffee table
    const potMat = this.toonMat({ color: 0xf4eadc });
    const teapot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.15, 8), potMat);
    teapot.position.set(tblX, 0.44, tblZ - 0.12);
    teapot.castShadow = true;
    lounge.add(teapot);
    const teacup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 8), potMat);
    teacup.position.set(tblX - 0.1, 0.41, tblZ + 0.18);
    teacup.castShadow = true;
    lounge.add(teacup);

    this.roomGroup.add(lounge);
  }

  buildPlant() {
    this.plantGroup = new THREE.Group();
    this.plantGroup.position.set(-2.32, 0.04, -2.32);

    const potMat = this.toonMat({ color: 0xbd623e });
    const soilMat = this.toonMat({ color: 0x3b261d });
    this.plantLeafMat1 = this.toonMat({ color: 0x5ea651 });
    this.plantLeafMat2 = this.toonMat({ color: 0x7ac462 });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 8), potMat);
    pot.position.y = 0.21;
    pot.castShadow = true;
    pot.receiveShadow = true;
    this.plantGroup.add(pot);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.3, 0.08, 8), potMat);
    rim.position.y = 0.43;
    rim.castShadow = true;
    this.plantGroup.add(rim);

    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 8), soilMat);
    soil.position.y = 0.45;
    this.plantGroup.add(soil);

    this.plantLeaves = new THREE.Group();
    this.plantLeaves.position.y = 0.46;
    const leafConfigs = [
      { rx: 0.45, ry: 0.2, rz: 0.25, h: 0.65, w: 0.26, mat: this.plantLeafMat1 },
      { rx: -0.35, ry: 1.4, rz: 0.45, h: 0.72, w: 0.28, mat: this.plantLeafMat2 },
      { rx: 0.3, ry: 2.6, rz: -0.4, h: 0.6, w: 0.24, mat: this.plantLeafMat1 },
      { rx: -0.45, ry: 3.8, rz: -0.25, h: 0.75, w: 0.3, mat: this.plantLeafMat2 },
      { rx: 0.15, ry: 5.0, rz: 0.35, h: 0.55, w: 0.22, mat: this.plantLeafMat1 },
    ];
    leafConfigs.forEach((cfg) => {
      const pivot = new THREE.Group();
      pivot.rotation.set(cfg.rx, cfg.ry, cfg.rz);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, 0.04), cfg.mat);
      blade.position.y = cfg.h * 0.5;
      blade.castShadow = true;
      pivot.add(blade);
      this.plantLeaves.add(pivot);
    });

    // Stage 3 extra upper leaves
    this.plantStage3Group = new THREE.Group();
    [
      { rx: 0.2, ry: 0.9, rz: 0.15, h: 0.85, w: 0.24, mat: this.plantLeafMat2 },
      { rx: -0.22, ry: 4.1, rz: -0.18, h: 0.82, w: 0.24, mat: this.plantLeafMat1 },
    ].forEach((cfg) => {
      const pivot = new THREE.Group();
      pivot.rotation.set(cfg.rx, cfg.ry, cfg.rz);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, cfg.h, 0.04), cfg.mat);
      blade.position.y = cfg.h * 0.5;
      blade.castShadow = true;
      pivot.add(blade);
      this.plantStage3Group.add(pivot);
    });
    this.plantStage3Group.visible = false;
    this.plantLeaves.add(this.plantStage3Group);

    // Stage 4 tiny cozy flower buds
    this.plantFlowersGroup = new THREE.Group();
    const budMat = this.toonMat({ color: 0xf59aa2 });
    [
      [0.12, 0.76, 0.08],
      [-0.14, 0.8, -0.06],
      [0.02, 0.86, -0.12],
    ].forEach(([fx, fy, fz]) => {
      this.addBox(this.plantFlowersGroup, 0.09, 0.09, 0.09, budMat, fx, fy, fz, false);
    });
    this.plantFlowersGroup.visible = false;
    this.plantLeaves.add(this.plantFlowersGroup);

    this.plantGroup.add(this.plantLeaves);
    this.roomGroup.add(this.plantGroup);
  }

  buildCatNook() {
    const nook = new THREE.Group();
    nook.position.set(-0.38, 0.05, -0.58);

    const puffMat = this.toonMat({ color: 0x628c7d });
    const puffTopMat = this.toonMat({ color: 0x79a696 });
    const puff = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.22, 10), puffMat);
    puff.position.y = 0.11;
    puff.castShadow = true;
    puff.receiveShadow = true;
    nook.add(puff);

    const puffCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.06, 10), puffTopMat);
    puffCap.position.y = 0.23;
    puffCap.castShadow = true;
    puffCap.receiveShadow = true;
    nook.add(puffCap);

    // Upgraded plump loaf Tabby Cat (placed on roomGroup so it can trot between puff & rug)
    this.catGroup = new THREE.Group();
    this.catGroup.position.set(CAT_PUFF_POS.x, CAT_PUFF_POS.y, CAT_PUFF_POS.z);

    const furMat = this.toonMat({ color: 0xe89046 });
    const stripeMat = this.toonMat({ color: 0xa85525 });
    const creamMat = this.toonMat({ color: 0xfce6c7 });
    const earMat = this.toonMat({ color: 0xf2a0a8 });

    // Plump rounded body loaf + tabby stripes + tucked cream paws
    this.catBody = this.addBox(this.catGroup, 0.48, 0.22, 0.38, furMat, -0.02, 0.11, 0);
    this.addBox(this.catGroup, 0.07, 0.23, 0.39, stripeMat, -0.1, 0.11, 0, false);
    this.addBox(this.catGroup, 0.07, 0.23, 0.39, stripeMat, 0.05, 0.11, 0, false);
    this.addBox(this.catGroup, 0.12, 0.07, 0.1, creamMat, 0.2, 0.04, -0.09, false);
    this.addBox(this.catGroup, 0.12, 0.07, 0.1, creamMat, 0.2, 0.04, 0.11, false);

    // Cute rounded head + muzzle + pink inner ears
    this.addBox(this.catGroup, 0.26, 0.24, 0.28, furMat, 0.2, 0.17, 0.05);
    this.addBox(this.catGroup, 0.12, 0.1, 0.18, creamMat, 0.28, 0.12, 0.06, false);
    this.catEarL = this.addBox(this.catGroup, 0.08, 0.1, 0.08, furMat, 0.17, 0.31, -0.04);
    this.addBox(this.catGroup, 0.04, 0.06, 0.04, earMat, 0.19, 0.31, -0.04, false);
    this.catEarR = this.addBox(this.catGroup, 0.08, 0.1, 0.08, furMat, 0.17, 0.31, 0.14);
    this.addBox(this.catGroup, 0.04, 0.06, 0.04, earMat, 0.19, 0.31, 0.14, false);

    // Stage 4 golden cozy collar
    this.catCollar = this.addBox(
      this.catGroup,
      0.08,
      0.16,
      0.29,
      this.toonMat({ color: 0xebc063 }),
      0.1,
      0.15,
      0.04,
      false
    );
    this.catCollar.visible = false;

    // Curled tail
    this.catTailPivot = new THREE.Group();
    this.catTailPivot.position.set(-0.22, 0.07, 0.12);
    this.addBox(this.catTailPivot, 0.26, 0.08, 0.09, furMat, -0.07, 0, 0.08);
    this.catGroup.add(this.catTailPivot);

    // Floating sleep Z cube (transparent + depthWrite:false so it never turns dark from outline)
    this.sleepZ = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.08),
      new THREE.MeshBasicMaterial({
        color: 0xf4e8ff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    this.sleepZ.position.set(0.24, 0.45, 0.06);
    this.catGroup.add(this.sleepZ);

    this.roomGroup.add(nook);
    this.roomGroup.add(this.catGroup);
  }

  buildDog() {
    // Unlockable chibi Shiba/Corgi pup (visible once totalFocusMinutes >= 600)
    this.dogGroup = new THREE.Group();
    this.dogGroup.position.set(DOG_REST_POS.x, DOG_REST_POS.y, DOG_REST_POS.z);
    this.dogGroup.rotation.y = 0.5;
    this.dogGroup.visible = false;

    const coatMat = this.toonMat({ color: 0xd99b52 });
    const creamMat = this.toonMat({ color: 0xfff1dc });
    const noseMat = new THREE.MeshBasicMaterial({ color: 0x24171a });
    const earMat = this.toonMat({ color: 0xb87535 });
    const bandanaMat = this.toonMat({ color: 0xd95757 });

    // Body + cream chest + legs
    this.dogBody = this.addBox(this.dogGroup, 0.48, 0.24, 0.34, coatMat, 0, 0.18, 0);
    this.addBox(this.dogGroup, 0.2, 0.18, 0.35, creamMat, 0.12, 0.15, 0, false);
    [[-0.14, -0.1], [-0.14, 0.1], [0.14, -0.1], [0.14, 0.1]].forEach(([lx, lz]) => {
      this.addBox(this.dogGroup, 0.09, 0.12, 0.09, creamMat, lx, 0.06, lz);
    });

    // Head + snout + pointy ears
    this.dogHead = new THREE.Group();
    this.dogHead.position.set(0.22, 0.3, 0);
    this.addBox(this.dogHead, 0.28, 0.26, 0.28, coatMat, 0, 0, 0);
    this.addBox(this.dogHead, 0.14, 0.12, 0.18, creamMat, 0.12, -0.05, 0, false);
    this.addBox(this.dogHead, 0.05, 0.04, 0.05, noseMat, 0.19, -0.02, 0, false);
    this.dogEarL = this.addBox(this.dogHead, 0.07, 0.12, 0.07, earMat, -0.02, 0.17, -0.09);
    this.dogEarR = this.addBox(this.dogHead, 0.07, 0.12, 0.07, earMat, -0.02, 0.17, 0.09);
    this.dogGroup.add(this.dogHead);

    // Stage 4 cozy red bandana collar
    this.dogCollar = this.addBox(this.dogGroup, 0.1, 0.14, 0.3, bandanaMat, 0.14, 0.22, 0, false);
    this.dogCollar.visible = false;

    // Curled wagging tail
    this.dogTailPivot = new THREE.Group();
    this.dogTailPivot.position.set(-0.24, 0.26, 0);
    this.addBox(this.dogTailPivot, 0.1, 0.16, 0.09, coatMat, -0.04, 0.07, 0);
    this.dogGroup.add(this.dogTailPivot);

    this.roomGroup.add(this.dogGroup);
  }

  buildStudyArea(woodMidMat, woodLightMat, trimMat, brassMat, laptopTex) {
    const desk = new THREE.Group();
    desk.position.set(1.48, 0.04, -2.12);

    this.addBox(desk, 2.25, 0.1, 1.05, woodLightMat, 0, 0.96, 0);
    this.addBox(desk, 0.12, 0.92, 0.96, woodMidMat, -1.0, 0.46, 0);
    this.addBox(desk, 0.68, 0.92, 0.98, woodMidMat, 0.72, 0.46, 0);
    for (let d = 0; d < 3; d++) {
      const dy = 0.2 + d * 0.27;
      this.addBox(desk, 0.58, 0.21, 0.04, woodLightMat, 0.72, dy, 0.5, false);
      this.addBox(desk, 0.16, 0.04, 0.04, brassMat, 0.72, dy, 0.53, false);
    }

    // Laptop
    const laptopGroup = new THREE.Group();
    laptopGroup.position.set(-0.34, 1.02, -0.1);
    const lapShellMat = this.toonMat({ color: 0xb0bccd });
    const lapScreenMat = new THREE.MeshBasicMaterial({ map: laptopTex });
    this.addBox(laptopGroup, 0.52, 0.04, 0.36, lapShellMat, 0, 0.02, 0.06);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.04, -0.12);
    lidPivot.rotation.x = -0.25;
    this.addBox(lidPivot, 0.52, 0.34, 0.03, lapShellMat, 0, 0.17, 0);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.28), lapScreenMat);
    screen.position.set(0, 0.17, 0.017);
    lidPivot.add(screen);
    laptopGroup.add(lidPivot);
    desk.add(laptopGroup);

    // Open notebook & pencil
    const paperMat = this.toonMat({ color: 0xfbf4e4 });
    this.addBox(desk, 0.38, 0.03, 0.28, paperMat, 0.22, 1.025, 0.08);
    this.addBox(desk, 0.16, 0.02, 0.03, brassMat, 0.48, 1.02, 0.12);

    // Steaming ceramic mug
    const mugMat = this.toonMat({ color: 0xf6ead8 });
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.16, 8), mugMat);
    mug.position.set(0.62, 1.09, 0.18);
    mug.castShadow = true;
    desk.add(mug);

    this.steamGroup = new THREE.Group();
    this.steamCubes = [];
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    for (let s = 0; s < 3; s++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), steamMat);
      cube.position.set(0.62 + (s - 1) * 0.03, 1.22 + s * 0.08, 0.18);
      cube.userData.phase = s * 0.85;
      this.steamGroup.add(cube);
      this.steamCubes.push(cube);
    }
    desk.add(this.steamGroup);

    // Desk Lamps (3 swappable shop variants at x=0.86, z=-0.2)
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xffb347,
      emissiveIntensity: 0.1,
    });

    // Variant 1: Classic articulated desk lamp
    this.lampClassicGroup = new THREE.Group();
    const lampMetal = this.toonMat({ color: 0x3b4459 });
    this.addBox(this.lampClassicGroup, 0.24, 0.04, 0.24, lampMetal, 0.86, 1.03, -0.2);
    const arm1 = this.addBox(this.lampClassicGroup, 0.05, 0.38, 0.05, lampMetal, 0.9, 1.22, -0.22);
    arm1.rotation.z = -0.22;
    const arm2 = this.addBox(this.lampClassicGroup, 0.05, 0.32, 0.05, lampMetal, 0.8, 1.48, -0.2);
    arm2.rotation.z = 0.55;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 8), lampMetal);
    shade.position.set(0.68, 1.56, -0.18);
    shade.rotation.z = 0.45;
    shade.castShadow = true;
    this.lampClassicGroup.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), this.lampBulbMat);
    bulb.position.set(0.65, 1.5, -0.17);
    this.lampClassicGroup.add(bulb);
    desk.add(this.lampClassicGroup);

    // Variant 2: Cozy Mushroom Lamp
    this.lampMushroomGroup = new THREE.Group();
    const mushStemMat = this.toonMat({ color: 0xf7efe0 });
    const mushCapMat = this.toonMat({ color: 0xd96b59 });
    const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.28, 8), mushStemMat);
    mStem.position.set(0.84, 1.15, -0.2);
    mStem.castShadow = true;
    this.lampMushroomGroup.add(mStem);
    const mCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 8), mushCapMat);
    mCap.position.set(0.84, 1.36, -0.2);
    mCap.castShadow = true;
    this.lampMushroomGroup.add(mCap);
    const mGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8), this.lampBulbMat);
    mGlow.position.set(0.84, 1.27, -0.2);
    this.lampMushroomGroup.add(mGlow);
    this.lampMushroomGroup.visible = false;
    desk.add(this.lampMushroomGroup);

    // Variant 3: Vintage Brass Banker Lamp
    this.lampBrassGroup = new THREE.Group();
    const emeraldShadeMat = this.toonMat({ color: 0x3b8763 });
    this.addBox(this.lampBrassGroup, 0.26, 0.05, 0.22, brassMat, 0.84, 1.035, -0.2);
    this.addBox(this.lampBrassGroup, 0.06, 0.34, 0.06, brassMat, 0.84, 1.22, -0.2);
    this.addBox(this.lampBrassGroup, 0.26, 0.12, 0.18, emeraldShadeMat, 0.78, 1.4, -0.2);
    this.addBox(this.lampBrassGroup, 0.16, 0.05, 0.1, this.lampBulbMat, 0.78, 1.33, -0.2, false);
    this.lampBrassGroup.visible = false;
    desk.add(this.lampBrassGroup);

    this.roomGroup.add(desk);

    // Study Chair
    const chair = new THREE.Group();
    chair.position.set(1.14, 0.04, -1.16);
    const cushionMat = this.toonMat({ color: 0x628e81 });
    this.addBox(chair, 0.56, 0.09, 0.54, cushionMat, 0, 0.52, 0);
    this.addBox(chair, 0.54, 0.56, 0.1, cushionMat, 0, 0.82, 0.24);
    this.addBox(chair, 0.1, 0.42, 0.1, trimMat, 0, 0.28, 0);
    this.addBox(chair, 0.5, 0.06, 0.1, trimMat, 0, 0.05, 0);
    this.addBox(chair, 0.1, 0.06, 0.5, trimMat, 0, 0.05, 0);
    this.roomGroup.add(chair);

    // Upgraded Chibi 3D Avatar
    const primaryRig = this.createChibiRig(PRIMARY_AVATAR_PALETTE);
    this.avatarGroup = primaryRig.group;
    this.avatarGroup.position.set(1.14, 0.56, -1.18);
    this.seatedThighs = primaryRig.seatedThighs;
    this.legLPivot = primaryRig.legLPivot;
    this.legRPivot = primaryRig.legRPivot;
    this.avatarUpper = primaryRig.upper;
    this.armL = primaryRig.armL;
    this.armR = primaryRig.armR;
    this.avatarHead = primaryRig.head;
    this.avatarBook = primaryRig.book;
    this.wateringCan = primaryRig.wateringCan;

    this.roomGroup.add(this.avatarGroup);
    this.guestAvatarsGroup = new THREE.Group();
    this.roomGroup.add(this.guestAvatarsGroup);
    this.applySeatedPose('sofa');
  }

  createChibiRig(palette = PRIMARY_AVATAR_PALETTE) {
    const group = new THREE.Group();

    const hoodieMat = this.toonMat({ color: palette.hoodie });
    const hoodieShadeMat = this.toonMat({ color: palette.hoodieShade });
    const skinMat = this.toonMat({ color: palette.skin });
    const blushMat = this.toonMat({ color: 0xeba196 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x24171a });
    const hairMat = this.toonMat({ color: palette.hair });
    const headphoneMat = this.toonMat({ color: palette.headphone });
    const pantsMat = this.toonMat({ color: palette.pants });
    const shoeMat = this.toonMat({ color: 0xf2e9dc });
    const paperMat = this.toonMat({ color: 0xfbf4e4 });

    const seatedThighs = this.addBox(group, 0.42, 0.16, 0.44, pantsMat, 0, 0.08, -0.08);

    const legLPivot = new THREE.Group();
    legLPivot.position.set(-0.11, 0.08, -0.26);
    this.addBox(legLPivot, 0.16, 0.42, 0.16, pantsMat, 0, -0.26, 0);
    this.addBox(legLPivot, 0.17, 0.1, 0.24, shoeMat, 0, -0.53, -0.04);
    group.add(legLPivot);

    const legRPivot = new THREE.Group();
    legRPivot.position.set(0.11, 0.08, -0.26);
    this.addBox(legRPivot, 0.16, 0.42, 0.16, pantsMat, 0, -0.26, 0);
    this.addBox(legRPivot, 0.17, 0.1, 0.24, shoeMat, 0, -0.53, -0.04);
    group.add(legRPivot);

    const upper = new THREE.Group();
    upper.position.set(0, 0.16, 0.02);
    this.addBox(upper, 0.44, 0.42, 0.34, hoodieMat, 0, 0.21, 0);
    this.addBox(upper, 0.36, 0.12, 0.14, hoodieShadeMat, 0, 0.37, 0.15);

    const armL = new THREE.Group();
    armL.position.set(-0.26, 0.33, -0.05);
    this.addBox(armL, 0.14, 0.14, 0.36, hoodieMat, 0, -0.04, -0.16);
    this.addBox(armL, 0.1, 0.1, 0.1, skinMat, 0, -0.04, -0.36);
    upper.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.26, 0.33, -0.05);
    this.addBox(armR, 0.14, 0.14, 0.36, hoodieMat, 0, -0.04, -0.16);
    this.addBox(armR, 0.1, 0.1, 0.1, skinMat, 0, -0.04, -0.36);
    upper.add(armR);

    const head = new THREE.Group();
    head.position.set(0, 0.62, -0.02);
    this.addBox(head, 0.46, 0.42, 0.44, skinMat, 0, 0, 0);
    this.addBox(head, 0.05, 0.06, 0.02, eyeMat, -0.1, -0.02, -0.22, false);
    this.addBox(head, 0.05, 0.06, 0.02, eyeMat, 0.1, -0.02, -0.22, false);
    this.addBox(head, 0.07, 0.04, 0.02, blushMat, -0.15, -0.08, -0.22, false);
    this.addBox(head, 0.07, 0.04, 0.02, blushMat, 0.15, -0.08, -0.22, false);
    this.addBox(head, 0.5, 0.2, 0.48, hairMat, 0, 0.16, 0.02);
    this.addBox(head, 0.5, 0.36, 0.16, hairMat, 0, 0.02, 0.19);
    this.addBox(head, 0.14, 0.12, 0.08, hairMat, -0.14, 0.09, -0.21);
    this.addBox(head, 0.14, 0.12, 0.08, hairMat, 0.14, 0.09, -0.21);
    this.addBox(head, 0.16, 0.08, 0.08, hairMat, 0, 0.11, -0.21);
    this.addBox(head, 0.56, 0.07, 0.1, headphoneMat, 0, 0.27, 0);
    this.addBox(head, 0.08, 0.2, 0.18, headphoneMat, -0.27, 0.02, 0);
    this.addBox(head, 0.08, 0.2, 0.18, headphoneMat, 0.27, 0.02, 0);
    upper.add(head);

    const book = new THREE.Group();
    book.position.set(0, 0.22, -0.44);
    book.rotation.x = 0.45;
    this.addBox(book, 0.32, 0.03, 0.22, this.toonMat({ color: 0xb85c4b }), 0, 0, 0, false);
    this.addBox(book, 0.28, 0.04, 0.19, paperMat, 0, 0.015, 0, false);
    book.visible = false;
    upper.add(book);

    const wateringCan = new THREE.Group();
    wateringCan.position.set(0.26, 0.2, -0.44);
    const canMat = this.toonMat({ color: 0x62a8b8 });
    this.addBox(wateringCan, 0.18, 0.16, 0.2, canMat, 0, 0, 0, false);
    const spout = this.addBox(wateringCan, 0.05, 0.05, 0.22, canMat, 0, 0.04, -0.18, false);
    spout.rotation.x = -0.35;
    wateringCan.visible = false;
    upper.add(wateringCan);

    // Portable lap mini-laptop for Study Room guests
    const laptop = new THREE.Group();
    laptop.position.set(0, 0.14, -0.34);
    const lapShellMat = this.toonMat({ color: 0xb0bccd });
    const lapScreenMat = new THREE.MeshBasicMaterial(
      this.laptopTex ? { map: this.laptopTex } : { color: 0x63e8ff }
    );
    this.addBox(laptop, 0.38, 0.03, 0.25, lapShellMat, 0, 0, 0, false);
    const laptopLid = new THREE.Group();
    laptopLid.position.set(0, 0.02, -0.11);
    laptopLid.rotation.x = -0.25;
    this.addBox(laptopLid, 0.38, 0.23, 0.025, lapShellMat, 0, 0.115, 0, false);
    const lapScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.19), lapScreenMat);
    lapScreen.position.set(0, 0.12, 0.015);
    laptopLid.add(lapScreen);
    laptop.add(laptopLid);
    laptop.visible = false;
    upper.add(laptop);

    group.add(upper);

    return {
      group,
      seatedThighs,
      legLPivot,
      legRPivot,
      upper,
      armL,
      armR,
      head,
      book,
      wateringCan,
      laptop,
      laptopLid,
    };
  }

  setPrimaryAvatarVisible(visible) {
    if (this.avatarGroup) {
      this.avatarGroup.visible = Boolean(visible);
    }
  }

  setPrimaryAvatarLabel(labelObj) {
    this.primaryAvatarLabel = labelObj && labelObj.nickname
      ? {
          id: String(labelObj.id || 'primary'),
          nickname: String(labelObj.nickname),
          isHost: Boolean(labelObj.isHost),
          isSelf: Boolean(labelObj.isSelf),
        }
      : null;
  }

  setStudyRoomMode(enabled, { roomCode = '', clockOffsetMs = 0, hostId = '', immediate = false } = {}) {
    const wasEnabled = this.studyRoomMode;
    const prevCode = this.studyRoomCode;
    this.studyRoomMode = Boolean(enabled);

    if (this.studyRoomMode) {
      const nextCode = String(roomCode || prevCode || '').trim().toUpperCase();
      this.studyRoomCode = nextCode;
      if (Number.isFinite(clockOffsetMs)) {
        this.studyClockOffsetMs = clockOffsetMs;
      }
      if (hostId) {
        this.studyHostId = String(hostId);
      }
      if (!wasEnabled || (nextCode && nextCode !== prevCode)) {
        this.lastStudySlotKey = '';
        this.lastStudyTimeSlot = -1;
      }
      if (!wasEnabled && immediate && this.isFocusing) {
        this.walkQueue = [];
        this.applySeatedPose('desk');
      }
    } else {
      this.studyRoomCode = '';
      this.studyHostId = '';
      this.lastStudySlotKey = '';
      this.lastStudyTimeSlot = -1;
    }
  }

  getOccupiedStudyGroups(excludeId = null) {
    const occupied = new Set();
    if (excludeId !== 'primary' && this.avatarGroup && this.avatarGroup.visible) {
      const pKey = this.avatarPose === 'walking' ? this.walkTargetPose : this.avatarPose;
      if (pKey) occupied.add(pKey);
    }
    for (const g of this.guestAvatars) {
      if (excludeId && g.userId === excludeId) continue;
      if (g.stationId) occupied.add(g.stationId);
      if (g.targetStationId) occupied.add(g.targetStationId);
      const st = STUDY_GUEST_STATIONS.find((s) => s.id === (g.targetStationId || g.stationId));
      if (st?.groupKey) occupied.add(st.groupKey);
    }
    return occupied;
  }

  applyGuestStationPose(g, station) {
    if (!g || !g.rig || !station) return;
    const rig = g.rig;
    g.station = station;
    g.stationId = station.id;
    g.targetStationId = station.id;
    g.walking = false;
    g.walkQueue = [];

    rig.group.position.set(station.x + (g.offsetX || 0), station.y, station.z + (g.offsetZ || 0));
    rig.group.rotation.y = station.rotY;

    if (station.seated) {
      rig.seatedThighs.visible = true;
      rig.legLPivot.position.set(-0.11, 0.08, -0.26);
      rig.legRPivot.position.set(0.11, 0.08, -0.26);
    } else {
      rig.seatedThighs.visible = false;
      rig.legLPivot.position.set(-0.11, 0.06, 0);
      rig.legRPivot.position.set(0.11, 0.06, 0);
    }
    rig.legLPivot.rotation.x = 0;
    rig.legRPivot.rotation.x = 0;
    rig.armL.rotation.set(0, 0, 0);
    rig.armR.rotation.set(0, 0, 0);

    if (this.isFocusing) {
      rig.laptop.visible = station.focusProp === 'laptop';
      rig.book.visible = station.focusProp === 'book';
    } else {
      rig.laptop.visible = false;
      rig.book.visible = g.gesture === 'read';
    }
    rig.wateringCan.visible = false;
  }

  startGuestWalkTo(g, targetStation) {
    if (!g || !g.rig || !targetStation) return;
    const fromStation = g.station || STUDY_GUEST_STATIONS[0];
    const rig = g.rig;
    const waypoints = [];

    if (!g.walking && fromStation.exitPos) {
      waypoints.push({ ...fromStation.exitPos });
    }
    waypoints.push({ ...HUB_POS });
    if (targetStation.exitPos && targetStation.exitPos !== HUB_POS) {
      waypoints.push({ ...targetStation.exitPos });
    }
    waypoints.push({
      x: targetStation.x + (g.offsetX || 0),
      y: targetStation.y,
      z: targetStation.z + (g.offsetZ || 0),
    });

    g.station = targetStation;
    g.targetStationId = targetStation.id;
    g.walking = true;
    g.walkQueue = waypoints;
    rig.laptop.visible = false;
    rig.book.visible = false;
    rig.seatedThighs.visible = false;
    rig.legLPivot.position.set(-0.11, 0.06, 0);
    rig.legRPivot.position.set(0.11, 0.06, 0);
  }

  getHiddenGuestCount() {
    return this.hiddenGuestCount;
  }

  _pickOverflowFloorSpot(seedIndex = 0, usedSpotIndices = null) {
    const total = OVERFLOW_FLOOR_SPOTS.length;
    const start = ((Number(seedIndex) || 0) % total + total) % total;
    if (usedSpotIndices) {
      for (let offset = 0; offset < total; offset++) {
        const spotIdx = (start + offset) % total;
        if (!usedSpotIndices.has(spotIdx)) {
          usedSpotIndices.add(spotIdx);
          return OVERFLOW_FLOOR_SPOTS[spotIdx];
        }
      }
    }
    return OVERFLOW_FLOOR_SPOTS[start];
  }

  setGuestAvatars(guests = []) {
    if (!this.guestAvatarsGroup) return;
    const { coreGuests, visibleGuests, hiddenGuestCount } = resolveVisibleGuests(guests, MAX_VISIBLE_GUEST_AVATARS);

    const signature = `${hiddenGuestCount}|` + visibleGuests
      .map((g) => `${g.userId || ''}:${g.nickname || ''}:${g.isSelf ? '1' : '0'}:${g.isExtraSelf ? '1' : '0'}`)
      .join('|');
    if (signature === this.guestSignature) return;
    this.guestSignature = signature;
    this.hiddenGuestCount = hiddenGuestCount;

    const existingById = new Map(this.guestAvatars.map((g) => [g.userId, g]));
    const incomingIds = new Set(visibleGuests.map((g, idx) => String(g.userId || `guest-${idx}`)));

    // Dispose and remove guests who left without disturbing staying guests
    for (const g of this.guestAvatars) {
      if (!incomingIds.has(g.userId)) {
        if (g.rig?.group) {
          this.guestAvatarsGroup.remove(g.rig.group);
          g.rig.group.traverse((obj) => {
            if (obj.isMesh) {
              if (obj.geometry) obj.geometry.dispose();
              if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
                else obj.material.dispose();
              }
            }
          });
        }
      }
    }

    const coreIds = coreGuests.map((g, idx) => String(g.userId || `guest-${idx}`));
    const coreIdSet = new Set(coreIds);
    const prevGuestStations = {};
    for (const g of this.guestAvatars) {
      if (coreIdSet.has(g.userId) && (g.targetStationId || g.stationId)) {
        prevGuestStations[g.userId] = g.targetStationId || g.stationId;
      }
    }

    const choreo = this.studyRoomMode
      ? computeStudyRoomChoreography({
          roomCode: this.studyRoomCode,
          nowMs: Date.now() + this.studyClockOffsetMs,
          hostId: this.studyHostId,
          guestIds: coreIds,
          isFocusing: this.isFocusing,
          prevGuestStations,
        })
      : null;

    const usedOverflowSpots = new Set();
    const nextGuests = [];
    visibleGuests.forEach((guest, idx) => {
      const uid = String(guest.userId || `guest-${idx}`);
      const homeIdx = idx % STUDY_GUEST_STATIONS.length;
      const isExtraSelf = Boolean(guest.isExtraSelf);
      const assigned = isExtraSelf ? null : choreo?.guests?.[uid];
      const ring = isExtraSelf
        ? 1
        : (assigned && Number.isFinite(Number(assigned.overflowRing))
            ? Number(assigned.overflowRing)
            : Math.floor(idx / STUDY_GUEST_STATIONS.length));
      const needsOverflow = isExtraSelf || ring > 0;

      const existing = existingById.get(uid);
      if (existing) {
        existing.nickname = String(guest.nickname || 'Visitante');
        existing.isHost = Boolean(guest.isHost);
        existing.isSelf = Boolean(guest.isSelf);
        existing.isExtraSelf = isExtraSelf;
        existing.guestIndex = idx;
        existing.homeStationIdx = homeIdx;
        existing.offsetX = 0;
        existing.offsetZ = 0;
        if (needsOverflow) {
          const spot = this._pickOverflowFloorSpot(idx, usedOverflowSpots);
          if (!String(existing.targetStationId || '').startsWith('overflow_')) {
            this.applyGuestStationPose(existing, spot);
          }
        }
        nextGuests.push(existing);
        return;
      }

      const station = needsOverflow
        ? this._pickOverflowFloorSpot(idx, usedOverflowSpots)
        : ((assigned && STUDY_GUEST_STATIONS.find((s) => s.id === assigned.stationId))
            || STUDY_GUEST_STATIONS[homeIdx]);
      const rig = this.createChibiRig(pickGuestPalette(guest.userId || guest.nickname));

      const entry = {
        userId: uid,
        nickname: String(guest.nickname || 'Visitante'),
        isHost: Boolean(guest.isHost),
        isSelf: Boolean(guest.isSelf),
        isExtraSelf,
        guestIndex: idx,
        rig,
        homeStationIdx: homeIdx,
        stationId: station.id,
        targetStationId: station.id,
        station,
        offsetX: 0,
        offsetZ: 0,
        walking: false,
        walkQueue: [],
        walkCycle: 0,
        idleTimer: 7 + idx * 3.2,
        gesture: assigned?.gesture || (idx % 2 === 0 ? 'read' : 'relax'),
        gestureTimer: 4.5 + idx * 1.7,
        phase: idx * 1.17,
      };

      this.applyGuestStationPose(entry, station);
      this.guestAvatarsGroup.add(rig.group);
      nextGuests.push(entry);
    });

    this.guestAvatars = nextGuests;
    this.lastStudySlotKey = '';
  }

  getAvatarLabelAnchors() {
    if (!this.camera) return [];
    this.camera.updateMatrixWorld();
    const anchors = [];
    const tmp = new THREE.Vector3();

    if (this.avatarGroup && this.avatarGroup.visible && this.primaryAvatarLabel) {
      this.avatarGroup.getWorldPosition(tmp);
      tmp.y += 1.24;
      tmp.project(this.camera);
      anchors.push({
        id: this.primaryAvatarLabel.id,
        nickname: this.primaryAvatarLabel.nickname,
        isHost: this.primaryAvatarLabel.isHost,
        isSelf: this.primaryAvatarLabel.isSelf,
        xPct: (tmp.x * 0.5 + 0.5) * 100,
        yPct: (-tmp.y * 0.5 + 0.5) * 100,
      });
    }

    for (const g of this.guestAvatars) {
      if (!g.rig?.group || !g.rig.group.visible) continue;
      g.rig.group.getWorldPosition(tmp);
      tmp.y += 1.24;
      tmp.project(this.camera);
      anchors.push({
        id: g.userId,
        nickname: g.nickname,
        isHost: g.isHost,
        isSelf: g.isSelf,
        xPct: (tmp.x * 0.5 + 0.5) * 100,
        yPct: (-tmp.y * 0.5 + 0.5) * 100,
      });
    }

    return anchors;
  }

  isWalking() {
    return this.avatarPose === 'walking' || this.guestAvatars.some((g) => g.walking);
  }

  buildWalkPath(fromPose, toPose) {
    const target = AVATAR_STATIONS[toPose];
    const waypoints = [];

    if (fromPose === 'desk') {
      waypoints.push({ ...DESK_EXIT_POS });
    } else if (fromPose === 'sofa') {
      waypoints.push({ ...SOFA_EXIT_POS });
    } else if (fromPose === 'bed') {
      waypoints.push({ ...BED_EXIT_POS });
    } else if (fromPose === 'plant') {
      waypoints.push({ ...NORTH_PASS }, { ...NORTH_ENTRY_PASS });
    } else if (fromPose === 'window') {
      waypoints.push({ ...SW_PASS });
    }

    waypoints.push({ ...HUB_POS });

    if (toPose === 'desk') {
      waypoints.push({ ...DESK_EXIT_POS });
    } else if (toPose === 'sofa') {
      waypoints.push({ ...SOFA_EXIT_POS });
    } else if (toPose === 'bed') {
      waypoints.push({ ...BED_EXIT_POS });
    } else if (toPose === 'plant') {
      waypoints.push({ ...NORTH_ENTRY_PASS }, { ...NORTH_PASS });
    } else if (toPose === 'window') {
      waypoints.push({ ...SW_PASS });
    }

    waypoints.push({ x: target.x, y: target.y, z: target.z });
    return waypoints;
  }

  setFocusActive(isFocusing, immediate = false) {
    const prevFocusing = this.isFocusing;
    this.isFocusing = Boolean(isFocusing);
    const desiredPose = this.isFocusing ? 'desk' : 'sofa';

    if (this.laptopLight) {
      const cfg = MOOD_CONFIGS[this.getActiveMoodKey()];
      this.laptopLight.intensity = cfg.laptopInt * (this.isFocusing ? 1.2 : 0.75);
    }

    if (this.studyRoomMode) {
      if (this.isFocusing) {
        const coreIds = this.guestAvatars.filter((g) => !g.isExtraSelf).map((g) => g.userId);
        const choreo = computeStudyRoomChoreography({
          roomCode: this.studyRoomCode,
          nowMs: Date.now() + this.studyClockOffsetMs,
          hostId: this.studyHostId,
          guestIds: coreIds,
          isFocusing: true,
        });
        const usedOverflowSpots = new Set();
        for (let i = 0; i < this.guestAvatars.length; i++) {
          const g = this.guestAvatars[i];
          g.offsetX = 0;
          g.offsetZ = 0;
          const assign = g.isExtraSelf ? null : choreo.guests[g.userId];
          const ring = g.isExtraSelf
            ? 1
            : (assign && Number.isFinite(Number(assign.overflowRing)) ? Number(assign.overflowRing) : 0);
          const homeStation = (g.isExtraSelf || ring > 0)
            ? this._pickOverflowFloorSpot(g.guestIndex ?? i, usedOverflowSpots)
            : (STUDY_GUEST_STATIONS.find((s) => s.id === assign?.stationId)
                || STUDY_GUEST_STATIONS[g.homeStationIdx]
                || STUDY_GUEST_STATIONS[0]);
          if (immediate || this.reducedMotion) {
            this.applyGuestStationPose(g, homeStation);
          } else if (g.targetStationId !== homeStation.id || (!g.walking && g.stationId !== homeStation.id)) {
            this.startGuestWalkTo(g, homeStation);
          } else if (!g.walking) {
            this.applyGuestStationPose(g, homeStation);
          }
        }
      } else {
        if (prevFocusing) {
          this.lastStudySlotKey = '';
        }
        for (const g of this.guestAvatars) {
          g.rig.laptop.visible = false;
          if (!g.walking) {
            g.rig.book.visible = g.gesture === 'read';
          }
        }
      }
    }

    if (immediate) {
      this.walkQueue = [];
      this.applySeatedPose(desiredPose);
      return;
    }

    if (this.isFocusing) {
      if (this.avatarPose === 'desk' && this.walkQueue.length === 0) return;
      if (this.avatarPose === 'walking' && this.walkTargetPose === 'desk') return;
      this.startWalkTo('desk');
    } else if (this.studyRoomMode) {
      if (prevFocusing) {
        this.lastStudySlotKey = '';
      }
    } else {
      const idleChoices = IDLE_STATION_KEYS;
      const fallbackIdle = idleChoices[0] || 'sofa';
      if (IDLE_STATION_KEYS.includes(this.avatarPose) && this.walkQueue.length === 0) return;
      if (this.avatarPose === 'walking' && IDLE_STATION_KEYS.includes(this.walkTargetPose)) return;
      this.idleSwitchTimer = 24 + Math.random() * 10;
      this.startWalkTo(fallbackIdle);
    }
  }

  triggerIdleWalk() {
    if (this.isFocusing) return false;
    const current = this.avatarPose === 'walking' ? this.walkTargetPose : this.avatarPose;
    const choices = IDLE_STATION_KEYS.filter((k) => k !== current);
    const nextStation = choices[Math.floor(Math.random() * choices.length)] || 'window';
    this.idleSwitchTimer = 26 + Math.random() * 14;
    this.startWalkTo(nextStation);
    return true;
  }

  startWalkTo(targetPose) {
    if (!this.avatarGroup || !AVATAR_STATIONS[targetPose]) return;
    const fromPose = this.avatarPose;
    this.walkTargetPose = targetPose;
    this.avatarPose = 'walking';
    this.avatarBook.visible = false;
    this.wateringCan.visible = false;
    this.seatedThighs.visible = false;
    this.legLPivot.position.set(-0.11, 0.06, 0);
    this.legRPivot.position.set(0.11, 0.06, 0);

    if (fromPose === 'walking') {
      // Already standing in corridor: route cleanly through hub to target
      const target = AVATAR_STATIONS[targetPose];
      const tail = [{ ...HUB_POS }];
      if (targetPose === 'desk') tail.push({ ...DESK_EXIT_POS });
      else if (targetPose === 'sofa') tail.push({ ...SOFA_EXIT_POS });
      else if (targetPose === 'bed') tail.push({ ...BED_EXIT_POS });
      else if (targetPose === 'plant') tail.push({ ...NORTH_ENTRY_PASS }, { ...NORTH_PASS });
      else if (targetPose === 'window') tail.push({ ...SW_PASS });
      tail.push({ x: target.x, y: target.y, z: target.z });
      this.walkQueue = tail;
    } else {
      this.walkQueue = this.buildWalkPath(fromPose, targetPose);
    }
  }

  computeAvoidedDirection(posX, posZ, dirX, dirZ, targetX, targetZ) {
    let steerX = dirX;
    let steerZ = dirZ;

    const obstacles = [
      { x: CAT_PUFF_POS.x, z: CAT_PUFF_POS.z, r: 0.85 },
      { x: this.catGroup.position.x, z: this.catGroup.position.z, r: 0.72 },
    ];
    if (this.dogGroup && this.dogGroup.visible) {
      obstacles.push({ x: this.dogGroup.position.x, z: this.dogGroup.position.z, r: 0.72 });
    }

    for (const obs of obstacles) {
      const targetDist = Math.hypot(targetX - obs.x, targetZ - obs.z);
      if (targetDist < obs.r * 0.7) continue;

      const offX = posX - obs.x;
      const offZ = posZ - obs.z;
      const dist = Math.hypot(offX, offZ);
      if (dist > 0.001 && dist < obs.r) {
        const nx = offX / dist;
        const nz = offZ / dist;
        const strength = (obs.r - dist) / obs.r;

        // Tangent aligned with desired forward direction so the avatar curves cleanly around
        let tx = -nz;
        let tz = nx;
        if (tx * dirX + tz * dirZ < 0) {
          tx = -tx;
          tz = -tz;
        }
        steerX += (nx * 1.15 + tx * 1.45) * strength;
        steerZ += (nz * 1.15 + tz * 1.45) * strength;
      }
    }

    const len = Math.hypot(steerX, steerZ);
    if (len < 0.001) return { x: dirX, z: dirZ };
    return { x: steerX / len, z: steerZ / len };
  }

  applySeatedPose(pose) {
    if (!this.avatarGroup) return;
    const station = AVATAR_STATIONS[pose] || AVATAR_STATIONS.sofa;
    this.avatarPose = pose;
    this.walkTargetPose = pose;
    this.walkQueue = [];

    this.avatarGroup.position.set(station.x, station.y, station.z);
    this.avatarGroup.rotation.y = station.rotY;

    if (station.seated) {
      this.seatedThighs.visible = true;
      this.legLPivot.position.set(-0.11, 0.08, -0.26);
      this.legRPivot.position.set(0.11, 0.08, -0.26);
    } else {
      this.seatedThighs.visible = false;
      this.legLPivot.position.set(-0.11, 0.06, 0);
      this.legRPivot.position.set(0.11, 0.06, 0);
    }
    this.legLPivot.rotation.x = 0;
    this.legRPivot.rotation.x = 0;
    this.armL.rotation.set(0, 0, 0);
    this.armR.rotation.set(0, 0, 0);
    this.avatarBook.visible = pose === 'sofa';
    this.wateringCan.visible = pose === 'plant';
  }

  setCompanions({ cat, plant, dog } = {}) {
    if (cat) {
      this.catState = {
        stage: Math.max(1, Math.min(4, Number(cat.stage) || 1)),
        mood: cat.mood === 'bored' ? 'bored' : 'happy',
      };
    }
    if (plant) {
      this.plantState = {
        stage: Math.max(1, Math.min(4, Number(plant.stage) || 1)),
        wilted: Boolean(plant.wilted),
      };
    }
    if (dog) {
      this.dogState = {
        unlocked: Boolean(dog.unlocked),
        stage: Math.max(1, Math.min(4, Number(dog.stage) || 1)),
        mood: dog.mood === 'bored' ? 'bored' : 'happy',
      };
    }
    this.applyCompanionVisuals();
  }

  applyCompanionVisuals() {
    if (this.catGroup) {
      const catScales = [0.86, 0.98, 1.08, 1.18];
      const sc = catScales[(this.catState.stage || 1) - 1] || 0.86;
      this.catGroup.scale.setScalar(sc);
      if (this.catCollar) {
        this.catCollar.visible = this.catState.stage >= 4;
      }
      const bored = this.catState.mood === 'bored';
      if (this.catEarL) this.catEarL.rotation.x = bored ? 0.36 : 0;
      if (this.catEarR) this.catEarR.rotation.x = bored ? 0.36 : 0;
    }

    if (this.plantLeaves) {
      const plantScales = [0.84, 0.96, 1.08, 1.16];
      const ps = plantScales[(this.plantState.stage || 1) - 1] || 0.84;
      this.plantLeaves.scale.setScalar(ps);
      if (this.plantStage3Group) {
        this.plantStage3Group.visible = this.plantState.stage >= 3;
      }
      if (this.plantFlowersGroup) {
        this.plantFlowersGroup.visible = this.plantState.stage >= 4;
      }
      const wilted = Boolean(this.plantState.wilted);
      this.plantLeaves.rotation.x = wilted ? 0.22 : 0;
      this.plantLeafMat1.color.setHex(wilted ? 0x7c8545 : 0x5ea651);
      this.plantLeafMat2.color.setHex(wilted ? 0x949e56 : 0x7ac462);
    }

    if (this.dogGroup) {
      this.dogGroup.visible = Boolean(this.dogState.unlocked);
      const dogScales = [0.84, 0.96, 1.08, 1.18];
      const ds = dogScales[(this.dogState.stage || 1) - 1] || 0.84;
      this.dogGroup.scale.setScalar(ds);
      if (this.dogCollar) {
        this.dogCollar.visible = this.dogState.stage >= 4;
      }
      const boredDog = this.dogState.mood === 'bored';
      if (this.dogEarL) this.dogEarL.rotation.x = boredDog ? 0.42 : 0;
      if (this.dogEarR) this.dogEarR.rotation.x = boredDog ? 0.42 : 0;
    }
  }

  applyDecor(equipped = {}) {
    this.equippedDecor = { ...this.equippedDecor, ...equipped };
    const eq = this.equippedDecor;

    if (this.rugMat && this.textures[eq.rug]) {
      this.rugMat.map = this.textures[eq.rug];
      this.rugMat.needsUpdate = true;
    }
    if (this.posterMat && this.textures[eq.poster]) {
      this.posterMat.map = this.textures[eq.poster];
      this.posterMat.needsUpdate = true;
    }
    if (this.lampClassicGroup) {
      this.lampClassicGroup.visible = eq.lamp === 'lamp_classic';
      this.lampMushroomGroup.visible = eq.lamp === 'lamp_mushroom';
      this.lampBrassGroup.visible = eq.lamp === 'lamp_brass';
    }
    if (this.shelfClassicGroup) {
      this.shelfClassicGroup.visible = eq.shelf === 'shelf_classic';
      this.shelfPlushGroup.visible = eq.shelf === 'shelf_plush';
      this.shelfGlobeGroup.visible = eq.shelf === 'shelf_globe';
    }
    if (this.pillow1Mat && this.pillow2Mat) {
      if (eq.pillow === 'pillow_sunset') {
        this.pillow1Mat.color.setHex(0xe8a156);
        this.pillow2Mat.color.setHex(0xc46b84);
      } else {
        this.pillow1Mat.color.setHex(0xd97d64);
        this.pillow2Mat.color.setHex(0x7c9c82);
      }
    }
    if (this.fairyBulbMats) {
      const pastelColors = [0xffb3c6, 0xffe29a, 0xa8f0d4, 0xb3d4ff];
      this.fairyBulbMats.forEach((mat, idx) => {
        const hex = eq.lights === 'lights_pastel' ? pastelColors[idx % pastelColors.length] : 0xffc65c;
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      });
    }
  }

  buildWallDecor(woodMidMat, trimMat, posterTex) {
    // 1. Framed Pixel Chalkboard Poster (swappable texture)
    this.addBox(this.roomGroup, 1.06, 0.96, 0.06, trimMat, 1.55, 2.25, -2.9);
    this.posterMat = this.toonMat({ map: posterTex });
    const posterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.82),
      this.posterMat
    );
    posterMesh.position.set(1.55, 2.25, -2.865);
    this.roomGroup.add(posterMesh);

    // 2. Floating Wooden Bookshelf + Swappable Shelf Accents
    this.addBox(this.roomGroup, 1.48, 0.08, 0.34, woodMidMat, 0.1, 2.1, -2.76);
    const bookColors = [0xc95d57, 0x5e8b9c, 0xdba65c, 0x6c916a, 0x8f6b8d];
    bookColors.forEach((col, i) => {
      const bh = 0.34 + ((i * 7) % 3) * 0.06;
      this.addBox(
        this.roomGroup,
        0.1,
        bh,
        0.22,
        this.toonMat({ color: col }),
        -0.46 + i * 0.11,
        2.14 + bh / 2,
        -2.76
      );
    });

    // Shelf accent variant 1: Classic ceramic plate
    this.shelfClassicGroup = new THREE.Group();
    this.addBox(this.shelfClassicGroup, 0.22, 0.22, 0.05, this.toonMat({ color: 0xf2eadc }), 0.24, 2.25, -2.84);
    this.roomGroup.add(this.shelfClassicGroup);

    // Shelf accent variant 2: Cozy Bear Plush
    this.shelfPlushGroup = new THREE.Group();
    const bearMat = this.toonMat({ color: 0xb87b4b });
    const snoutMat = this.toonMat({ color: 0xf2d9bc });
    this.addBox(this.shelfPlushGroup, 0.18, 0.18, 0.14, bearMat, 0.24, 2.23, -2.76);
    this.addBox(this.shelfPlushGroup, 0.16, 0.14, 0.14, bearMat, 0.24, 2.37, -2.76);
    this.addBox(this.shelfPlushGroup, 0.06, 0.06, 0.05, bearMat, 0.18, 2.45, -2.76, false);
    this.addBox(this.shelfPlushGroup, 0.06, 0.06, 0.05, bearMat, 0.3, 2.45, -2.76, false);
    this.addBox(this.shelfPlushGroup, 0.08, 0.06, 0.04, snoutMat, 0.24, 2.35, -2.68, false);
    this.shelfPlushGroup.visible = false;
    this.roomGroup.add(this.shelfPlushGroup);

    // Shelf accent variant 3: Desk Globe
    this.shelfGlobeGroup = new THREE.Group();
    this.addBox(this.shelfGlobeGroup, 0.14, 0.04, 0.14, trimMat, 0.24, 2.16, -2.76);
    this.addBox(this.shelfGlobeGroup, 0.04, 0.1, 0.04, trimMat, 0.24, 2.22, -2.76);
    const globeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      this.toonMat({ color: 0x5c96bd })
    );
    globeSphere.position.set(0.24, 2.34, -2.76);
    globeSphere.castShadow = true;
    this.shelfGlobeGroup.add(globeSphere);
    this.shelfGlobeGroup.visible = false;
    this.roomGroup.add(this.shelfGlobeGroup);

    // Trailing green vine hanging gently from left end of shelf
    const vineMat1 = this.toonMat({ color: 0x5da34f });
    const vineMat2 = this.toonMat({ color: 0x76bf5e });
    this.addBox(this.roomGroup, 0.14, 0.12, 0.14, this.toonMat({ color: 0xbd623e }), -0.56, 2.2, -2.75);
    this.addBox(this.roomGroup, 0.08, 0.18, 0.06, vineMat1, -0.56, 2.1, -2.62);
    this.addBox(this.roomGroup, 0.07, 0.22, 0.06, vineMat2, -0.52, 1.94, -2.61);
    this.addBox(this.roomGroup, 0.06, 0.16, 0.06, vineMat1, -0.59, 1.98, -2.62);

    // Tiny warm glowing lantern on right end of shelf
    this.lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb84d,
      emissiveIntensity: 0,
    });
    this.addBox(this.roomGroup, 0.18, 0.04, 0.18, trimMat, 0.62, 2.16, -2.75);
    this.addBox(this.roomGroup, 0.12, 0.16, 0.12, this.lanternGlowMat, 0.62, 2.26, -2.75, false);
    this.addBox(this.roomGroup, 0.18, 0.05, 0.18, trimMat, 0.62, 2.36, -2.75);

    // 3. Working 3D Analog Wall Clock
    const clockGroup = new THREE.Group();
    clockGroup.position.set(-1.55, 2.36, -2.88);
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), trimMat);
    clockRim.rotation.x = Math.PI / 2;
    clockRim.castShadow = true;
    clockGroup.add(clockRim);

    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.09, 12),
      this.toonMat({ color: 0xf7f0e1 })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockGroup.add(clockFace);

    const handMat = new THREE.MeshBasicMaterial({ color: 0x261813 });
    this.clockHourPivot = new THREE.Group();
    this.clockHourPivot.position.z = 0.055;
    const hrHand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.01), handMat);
    hrHand.position.y = 0.06;
    this.clockHourPivot.add(hrHand);
    clockGroup.add(this.clockHourPivot);

    this.clockMinPivot = new THREE.Group();
    this.clockMinPivot.position.z = 0.06;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.01), handMat);
    minHand.position.y = 0.09;
    this.clockMinPivot.add(minHand);
    clockGroup.add(this.clockMinPivot);

    this.roomGroup.add(clockGroup);

    // 4. Fairy Light Strand along both upper walls (excluded from normal pass!)
    this.fairyGroup = new THREE.Group();
    this.fairyBulbMats = [];
    const bulbPoints = [
      [-2.85, 3.35, -2.0], [-2.85, 3.22, -0.8], [-2.85, 3.28, 0.4], [-2.85, 3.38, 1.7],
      [-1.8, 3.32, -2.85], [-0.5, 3.2, -2.85], [0.8, 3.28, -2.85], [2.1, 3.36, -2.85],
    ];
    bulbPoints.forEach(([bx, by, bz]) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: 0xffc65c,
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), mat);
      bulb.position.set(bx, by, bz);
      this.fairyGroup.add(bulb);
      this.fairyBulbMats.push(mat);
    });
    this.roomGroup.add(this.fairyGroup);
  }

  applySeasonVisuals() {
    if (!this.windowCanopyMat1 || !this.windowCanopyMat2) return;
    const season = this.seasonKey || 'summer';
    const isSnowing = this.weatherCondition === 'snow' && this.getActiveMoodKey() !== 'rainy';

    const palettes = {
      spring: [0x76c768, 0x93db7e],
      summer: [0x4e9e4c, 0x6ab85f],
      autumn: [0xd67432, 0xe8a83e],
      winter: [0x3e6b58, 0x558570],
    };
    const [c1, c2] = palettes[season] || palettes.summer;
    this.windowCanopyMat1.color.setHex(c1);
    this.windowCanopyMat2.color.setHex(c2);

    if (this.windowBlossomsGroup) {
      this.windowBlossomsGroup.visible = season === 'spring' && !isSnowing;
    }
    if (this.windowTreeSnowGroup) {
      this.windowTreeSnowGroup.visible = season === 'winter' || isSnowing;
    }
    if (this.windowSnowCap) {
      this.windowSnowCap.visible = season === 'winter' || isSnowing;
    }
    if (this.autumnGroup) {
      this.autumnGroup.visible = season === 'autumn' && !isSnowing && !this.activeRain;
    }
    if (this.seasonSpringInterior) this.seasonSpringInterior.visible = season === 'spring';
    if (this.seasonSummerInterior) this.seasonSummerInterior.visible = season === 'summer';
    if (this.seasonAutumnInterior) this.seasonAutumnInterior.visible = season === 'autumn';
    if (this.seasonWinterInterior) this.seasonWinterInterior.visible = season === 'winter';
  }

  applyMoodConfig() {
    const activeMood = this.getActiveMoodKey();
    const cfg = MOOD_CONFIGS[activeMood];
    const effectiveWeather = activeMood === 'rainy' ? 'rain' : (this.weatherCondition || 'clear');
    const isRaining = effectiveWeather === 'rain';
    const isSnowing = effectiveWeather === 'snow';
    const isCloudy = effectiveWeather === 'cloudy' || isRaining || isSnowing;
    const isNight = activeMood === 'night';

    this.activeRain = isRaining;
    this.activeSnow = isSnowing;
    this.activeCloudy = isCloudy;

    this.postUniforms.uBgColor.value.setHex(cfg.bg);
    this.postUniforms.uOutlineColor.value.setHex(cfg.outline);
    this.skyMat.color.setHex(cfg.sky);
    this.celestialMat.color.setHex(cfg.celestial);

    let sunInt = cfg.sunInt;
    let sunbeamOpacity = cfg.sunbeamOpacity;
    let lampInt = cfg.lampInt;
    let lampEmissive = cfg.lampEmissive;
    let fairyEmissive = cfg.fairyEmissive;

    if (isRaining && activeMood !== 'rainy') {
      this.skyMat.color.lerp(new THREE.Color(isNight ? 0x161d30 : 0x6e859e), 0.72);
      sunInt *= 0.52;
      sunbeamOpacity = 0;
      lampInt = Math.max(lampInt, 1.35);
      lampEmissive = Math.max(lampEmissive, 1.0);
      fairyEmissive = Math.max(fairyEmissive, 0.8);
    } else if (isSnowing) {
      this.skyMat.color.lerp(new THREE.Color(isNight ? 0x202a42 : 0xc6d9eb), 0.65);
      sunInt *= 0.72;
      sunbeamOpacity *= 0.2;
      lampInt = Math.max(lampInt, 1.25);
      lampEmissive = Math.max(lampEmissive, 0.95);
      fairyEmissive = Math.max(fairyEmissive, 0.75);
    } else if (effectiveWeather === 'cloudy') {
      this.skyMat.color.lerp(new THREE.Color(isNight ? 0x1b2236 : 0x9fb5cc), 0.45);
      sunInt *= 0.76;
      sunbeamOpacity *= 0.35;
    }

    this.activeFairyEmissive = fairyEmissive;

    if (this.celestialMesh) {
      this.celestialMesh.visible = !isRaining && !isSnowing;
    }
    if (this.cloudMat) {
      this.cloudMat.color.setHex(isNight ? 0x455270 : (activeMood === 'sunset' ? 0xc49eb0 : (isRaining ? 0x9eb0c4 : 0xeaf1f8)));
    }
    if (this.cloudGroup) {
      this.cloudGroup.visible = isCloudy;
    }

    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiInt;

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = sunInt;
    this.sunLight.position.set(...cfg.sunPos);

    this.fillLight.color.setHex(cfg.fillColor);
    this.fillLight.intensity = cfg.fillInt;

    this.lampLight.intensity = lampInt;
    this.laptopLight.intensity = cfg.laptopInt;
    this.lampBulbMat.emissiveIntensity = lampEmissive;
    this.lanternGlowMat.emissiveIntensity = isRaining || isSnowing
      ? Math.max(cfg.lanternEmissive, 0.75)
      : cfg.lanternEmissive;

    this.sunbeamMat.color.setHex(cfg.sunbeamColor);
    this.sunbeamMat.opacity = sunbeamOpacity;
    this.sunbeamGroup.visible = sunbeamOpacity > 0;

    this.rainGroup.visible = isRaining;
    if (this.snowGroup) {
      this.snowGroup.visible = isSnowing;
    }

    this.applySeasonVisuals();
  }

  updateCameraTransform() {
    const baseRadius = 14.2;
    const baseYaw = Math.PI / 4;
    const basePitch = 0.56;

    const yaw = baseYaw + this.currentYaw + this.parallaxX * 0.035;
    const pitch = basePitch + this.currentPitch - this.parallaxY * 0.025;

    const cx = Math.cos(pitch) * Math.sin(yaw) * baseRadius;
    const cz = Math.cos(pitch) * Math.cos(yaw) * baseRadius;
    const cy = Math.sin(pitch) * baseRadius + this.lookTarget.y;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.lookTarget);
  }

  update(elapsedSec) {
    const cfg = MOOD_CONFIGS[this.getActiveMoodKey()];
    const dt = this.lastElapsedSec === null
      ? 0.016
      : Math.min(0.1, Math.max(0.001, elapsedSec - this.lastElapsedSec));
    this.lastElapsedSec = elapsedSec;

    this.currentYaw += (this.targetYaw - this.currentYaw) * 0.18;
    this.currentPitch += (this.targetPitch - this.currentPitch) * 0.18;
    this.updateCameraTransform();

    const now = new Date();
    const minFrac = now.getMinutes() + now.getSeconds() / 60;
    const hrFrac = (now.getHours() % 12) + minFrac / 60;
    this.clockMinPivot.rotation.z = -(minFrac / 60) * Math.PI * 2;
    this.clockHourPivot.rotation.z = -(hrFrac / 12) * Math.PI * 2;

    if (this.reducedMotion) {
      if (this.avatarPose === 'walking' && this.walkQueue.length > 0) {
        const dest = this.walkQueue[this.walkQueue.length - 1];
        this.avatarGroup.position.set(dest.x, dest.y, dest.z);
        this.applySeatedPose(this.walkTargetPose);
      }
      this.fairyBulbMats.forEach((mat) => {
        mat.emissiveIntensity = this.activeFairyEmissive || cfg.fairyEmissive || 0;
      });
      this.avatarHead.rotation.set(0, 0, 0);
      return;
    }

    // Autonomous cat: alternates gently between puff nap and rug play when happy
    const boredCat = this.catState.mood === 'bored';
    if (!boredCat) {
      this.catSwitchTimer -= dt;
      if (this.catSwitchTimer <= 0) {
        this.catMode = this.catMode === 'puff' ? 'rug' : 'puff';
        this.catSwitchTimer = 28 + Math.random() * 16;
      }
    } else {
      this.catMode = 'puff';
    }
    const catTarget = this.catMode === 'rug' ? CAT_RUG_POS : CAT_PUFF_POS;
    const catDx = catTarget.x - this.catGroup.position.x;
    const catDz = catTarget.z - this.catGroup.position.z;
    const catDist = Math.hypot(catDx, catDz);
    if (catDist > 0.03) {
      const step = Math.min(catDist, 0.9 * dt);
      this.catGroup.position.x += (catDx / catDist) * step;
      this.catGroup.position.z += (catDz / catDist) * step;
      this.catGroup.position.y += (catTarget.y - this.catGroup.position.y) * Math.min(1, dt * 6);
      const catYaw = Math.atan2(-catDz, catDx);
      this.catGroup.rotation.y += normalizeAngleDiff(catYaw, this.catGroup.rotation.y) * Math.min(1, dt * 8);
      this.sleepZ.visible = false;
      this.catBody.scale.set(1, 1 + Math.abs(Math.sin(elapsedSec * 9)) * 0.08, 1);
    } else {
      this.catGroup.position.set(catTarget.x, catTarget.y, catTarget.z);
      if (this.catMode === 'rug') {
        this.sleepZ.visible = false;
        this.catGroup.position.y = catTarget.y + Math.abs(Math.sin(elapsedSec * 3.5)) * 0.04;
        this.catTailPivot.rotation.y = Math.sin(elapsedSec * 4.5) * 0.35;
      } else {
        this.sleepZ.visible = true;
        const breath = 1 + Math.sin(elapsedSec * (boredCat ? 1.3 : 2.1)) * (boredCat ? 0.025 : 0.045);
        this.catBody.scale.set(1, breath, 1);
        this.catTailPivot.rotation.y = boredCat ? 0 : Math.sin(elapsedSec * 1.4) * 0.16;
        const zCycle = (elapsedSec * (boredCat ? 0.35 : 0.65)) % 1;
        this.sleepZ.position.y = 0.4 + zCycle * 0.36;
        this.sleepZ.position.x = 0.22 + Math.sin(zCycle * Math.PI * 2) * 0.04;
        const zScale = Math.sin(zCycle * Math.PI) * (boredCat ? 0.6 : 1);
        this.sleepZ.scale.setScalar(Math.max(0.01, zScale));
      }
    }
    this.catEarL.rotation.z = !boredCat && Math.sin(elapsedSec * 5.0) > 0.94 ? 0.18 : 0;

    // Unlockable Dog companion strolls gently between rest & play spots
    if (this.dogGroup && this.dogGroup.visible) {
      const boredDog = this.dogState.mood === 'bored';
      if (!boredDog) {
        this.dogSwitchTimer -= dt;
        if (this.dogSwitchTimer <= 0) {
          this.dogMode = this.dogMode === 'rest' ? 'play' : 'rest';
          this.dogSwitchTimer = 22 + Math.random() * 14;
        }
      } else {
        this.dogMode = 'rest';
      }
      const dogTarget = this.dogMode === 'play' ? DOG_PLAY_POS : DOG_REST_POS;
      const dDx = dogTarget.x - this.dogGroup.position.x;
      const dDz = dogTarget.z - this.dogGroup.position.z;
      const dDist = Math.hypot(dDx, dDz);
      if (dDist > 0.03) {
        const dStep = Math.min(dDist, 0.95 * dt);
        this.dogGroup.position.x += (dDx / dDist) * dStep;
        this.dogGroup.position.z += (dDz / dDist) * dStep;
        const dogYaw = Math.atan2(-dDz, dDx);
        this.dogGroup.rotation.y += normalizeAngleDiff(dogYaw, this.dogGroup.rotation.y) * Math.min(1, dt * 8);
        this.dogBody.position.y = 0.18 + Math.abs(Math.sin(elapsedSec * 10)) * 0.03;
      } else {
        this.dogBody.position.y = 0.18;
      }
      this.dogTailPivot.rotation.z = boredDog ? 0 : Math.sin(elapsedSec * (this.dogMode === 'play' ? 7 : 3)) * 0.28;
      this.dogHead.rotation.z = boredDog ? -0.1 : Math.sin(elapsedSec * 1.6) * 0.06;
    }

    // Avatar autonomous idle routine when not focusing (synced in Study Room, local random in Solo)
    const primaryVisible = !this.avatarGroup || this.avatarGroup.visible;
    const isInitialPlacement = this.lastStudyTimeSlot === -1 && this.avatarPose !== 'walking' && !this.guestAvatars.some((g) => g.walking);
    if (this.studyRoomMode && !this.isFocusing) {
      const syncedNow = Date.now() + this.studyClockOffsetMs;
      const sameTimeSlot = this.lastStudyTimeSlot !== -1
        && Math.floor(syncedNow / 12000) === this.lastStudyTimeSlot;
      const coreGuests = this.guestAvatars.filter((g) => !g.isExtraSelf);
      const prevGuestStations = sameTimeSlot
        ? Object.fromEntries(coreGuests.map((g) => [g.userId, g.targetStationId || g.stationId]).filter(([, s]) => Boolean(s)))
        : null;
      const choreo = computeStudyRoomChoreography({
        roomCode: this.studyRoomCode,
        nowMs: syncedNow,
        hostId: this.studyHostId,
        guestIds: coreGuests.map((g) => g.userId),
        isFocusing: false,
        prevGuestStations,
      });
      const slotKey = `${choreo.slotIndex}:${choreo.gestureSlot}:${this.guestAvatars.map((g) => g.userId).join(',')}`;
      if (slotKey !== this.lastStudySlotKey) {
        this.lastStudySlotKey = slotKey;
        this.lastStudyTimeSlot = choreo.slotIndex;

        if (primaryVisible && !sameTimeSlot) {
          const desiredHostPose = choreo.host.stationKey;
          const currentHostTarget = this.avatarPose === 'walking' ? this.walkTargetPose : this.avatarPose;
          if (desiredHostPose && desiredHostPose !== currentHostTarget) {
            if (isInitialPlacement || this.reducedMotion) {
              this.walkQueue = [];
              this.applySeatedPose(desiredHostPose);
            } else {
              this.startWalkTo(desiredHostPose);
            }
          }
        }

        const usedOverflowSpots = new Set();
        for (let i = 0; i < this.guestAvatars.length; i++) {
          const g = this.guestAvatars[i];
          g.offsetX = 0;
          g.offsetZ = 0;
          let st = null;
          if (g.isExtraSelf) {
            const gRng = mulberry32(hashString(`${this.studyRoomCode}:g:${choreo.gestureSlot}:${g.userId}`));
            g.gesture = GUEST_GESTURES[Math.floor(gRng() * GUEST_GESTURES.length)] || 'relax';
            st = this._pickOverflowFloorSpot(g.guestIndex ?? i, usedOverflowSpots);
          } else {
            const assign = choreo.guests[g.userId];
            if (!assign) continue;
            g.gesture = assign.gesture;
            const ring = Number(assign.overflowRing) || 0;
            st = ring > 0
              ? this._pickOverflowFloorSpot(g.guestIndex ?? i, usedOverflowSpots)
              : STUDY_GUEST_STATIONS.find((s) => s.id === assign.stationId);
          }
          if (st && st.id !== g.targetStationId) {
            if (isInitialPlacement || this.reducedMotion) {
              this.applyGuestStationPose(g, st);
            } else {
              this.startGuestWalkTo(g, st);
            }
          }
        }
      }
    } else if (!this.isFocusing && primaryVisible && this.avatarPose !== 'walking') {
      this.idleSwitchTimer -= dt;
      if (this.idleSwitchTimer <= 0) {
        const choices = IDLE_STATION_KEYS.filter((k) => k !== this.avatarPose);
        this.idleSwitchTimer = 22 + Math.random() * 14;
        if (choices.length > 0) {
          const nextPose = choices[Math.floor(Math.random() * choices.length)];
          this.startWalkTo(nextPose);
        }
      }
    }

    if (this.avatarPose === 'walking' && this.walkQueue.length > 0) {
      const target = this.walkQueue[0];
      const dx = target.x - this.avatarGroup.position.x;
      const dy = target.y - this.avatarGroup.position.y;
      const dz = target.z - this.avatarGroup.position.z;
      const horizDist = Math.hypot(dx, dz);
      const totalDist = Math.hypot(dx, dy, dz);

      if (totalDist < 0.05) {
        this.avatarGroup.position.set(target.x, target.y, target.z);
        this.walkQueue.shift();
        if (this.walkQueue.length === 0) {
          this.applySeatedPose(this.walkTargetPose);
        }
      } else {
        const step = Math.min(totalDist, 1.85 * dt);
        let moveX = dx / totalDist;
        const moveY = dy / totalDist;
        let moveZ = dz / totalDist;

        if (horizDist > 0.01) {
          const steered = this.computeAvoidedDirection(
            this.avatarGroup.position.x,
            this.avatarGroup.position.z,
            dx / horizDist,
            dz / horizDist,
            target.x,
            target.z
          );
          const horizRatio = horizDist / totalDist;
          moveX = steered.x * horizRatio;
          moveZ = steered.z * horizRatio;
        }

        this.avatarGroup.position.x += moveX * step;
        this.avatarGroup.position.y += moveY * step;
        this.avatarGroup.position.z += moveZ * step;

        if (horizDist > 0.01) {
          const desiredYaw = Math.atan2(-moveX, -moveZ);
          this.avatarGroup.rotation.y += normalizeAngleDiff(desiredYaw, this.avatarGroup.rotation.y) * Math.min(1, dt * 10);
        }

        this.walkCycle += dt * 10.5;
        const swing = Math.sin(this.walkCycle);
        this.legLPivot.rotation.x = swing * 0.48;
        this.legRPivot.rotation.x = -swing * 0.48;
        this.armL.rotation.x = -swing * 0.35;
        this.armR.rotation.x = swing * 0.35;
        this.avatarUpper.position.y = 0.16 + Math.abs(swing) * 0.045;
      }
      this.avatarHead.rotation.set(0, 0, 0);
    } else {
      const station = AVATAR_STATIONS[this.avatarPose] || AVATAR_STATIONS.sofa;
      this.avatarGroup.rotation.y += normalizeAngleDiff(station.rotY, this.avatarGroup.rotation.y) * Math.min(1, dt * 10);
      if (this.avatarPose === 'desk') {
        if (this.studyRoomMode && !this.isFocusing) {
          this.armL.rotation.x = 0.08 + Math.sin(elapsedSec * 1.6) * 0.08;
          this.armR.rotation.x = 0.08 + Math.cos(elapsedSec * 1.8) * 0.08;
        } else {
          this.armL.rotation.x = Math.sin(elapsedSec * 11) * 0.08;
          this.armR.rotation.x = Math.cos(elapsedSec * 11.5) * 0.08;
        }
      } else if (this.avatarPose === 'sofa') {
        this.armL.rotation.x = 0.14 + Math.sin(elapsedSec * 1.8) * 0.06;
        this.armR.rotation.x = 0.14 + Math.cos(elapsedSec * 1.8) * 0.06;
      } else if (this.avatarPose === 'plant') {
        this.armL.rotation.x = 0.05;
        this.armR.rotation.x = 0.28 + Math.sin(elapsedSec * 2.4) * 0.1;
        this.wateringCan.rotation.x = Math.sin(elapsedSec * 2.4) * 0.22;
      } else if (this.avatarPose === 'stretch') {
        const stretchLift = 2.4 + Math.sin(elapsedSec * 1.6) * 0.25;
        this.armL.rotation.x = stretchLift;
        this.armR.rotation.x = stretchLift;
      } else if (this.avatarPose === 'bed') {
        this.armL.rotation.x = -0.15;
        this.armR.rotation.x = -0.15;
        this.legLPivot.rotation.x = Math.sin(elapsedSec * 2.2) * 0.12;
        this.legRPivot.rotation.x = -Math.sin(elapsedSec * 2.2) * 0.12;
      } else {
        // Window gazing
        this.armL.rotation.x = 0.1 + Math.sin(elapsedSec * 1.5) * 0.05;
        this.armR.rotation.x = 0.1 + Math.cos(elapsedSec * 1.5) * 0.05;
      }

      if (this.audioPlaying) {
        this.avatarHead.rotation.x = Math.sin(elapsedSec * 4.2) * 0.06;
        this.avatarHead.rotation.z = Math.cos(elapsedSec * 2.1) * 0.03;
      } else if (!this.isFocusing) {
        this.avatarHead.rotation.set(
          Math.sin(elapsedSec * 1.1) * 0.05,
          Math.sin(elapsedSec * 0.7) * 0.22,
          0
        );
      } else {
        this.avatarHead.rotation.set(0, 0, 0);
      }
      this.avatarUpper.position.y = 0.16 + Math.sin(elapsedSec * 1.8) * 0.008;
    }

    for (const g of this.guestAvatars) {
      const rig = g.rig;
      if (g.walking && g.walkQueue.length > 0) {
        const target = g.walkQueue[0];
        const dx = target.x - rig.group.position.x;
        const dy = target.y - rig.group.position.y;
        const dz = target.z - rig.group.position.z;
        const horizDist = Math.hypot(dx, dz);
        const totalDist = Math.hypot(dx, dy, dz);

        if (totalDist < 0.05) {
          rig.group.position.set(target.x, target.y, target.z);
          g.walkQueue.shift();
          if (g.walkQueue.length === 0) {
            this.applyGuestStationPose(g, g.station);
          }
        } else {
          const step = Math.min(totalDist, 1.75 * dt);
          let moveX = dx / totalDist;
          const moveY = dy / totalDist;
          let moveZ = dz / totalDist;
          if (horizDist > 0.01) {
            const steered = this.computeAvoidedDirection(
              rig.group.position.x,
              rig.group.position.z,
              dx / horizDist,
              dz / horizDist,
              target.x,
              target.z
            );
            const horizRatio = horizDist / totalDist;
            moveX = steered.x * horizRatio;
            moveZ = steered.z * horizRatio;
          }
          rig.group.position.x += moveX * step;
          rig.group.position.y += moveY * step;
          rig.group.position.z += moveZ * step;
          if (horizDist > 0.01) {
            const desiredYaw = Math.atan2(-moveX, -moveZ);
            rig.group.rotation.y += normalizeAngleDiff(desiredYaw, rig.group.rotation.y) * Math.min(1, dt * 10);
          }
          g.walkCycle += dt * 10.5;
          const swing = Math.sin(g.walkCycle);
          rig.legLPivot.rotation.x = swing * 0.48;
          rig.legRPivot.rotation.x = -swing * 0.48;
          rig.armL.rotation.x = -swing * 0.35;
          rig.armR.rotation.x = swing * 0.35;
          rig.upper.position.y = 0.16 + Math.abs(swing) * 0.045;
          rig.head.rotation.set(0, 0, 0);
        }
        continue;
      }

      if (this.isFocusing) {
        const focusIsLaptop = g.station.focusProp === 'laptop';
        rig.laptop.visible = focusIsLaptop;
        rig.book.visible = !focusIsLaptop;
        if (focusIsLaptop) {
          rig.armL.rotation.x = 0.25 + Math.sin(elapsedSec * 10.5 + g.phase) * 0.08;
          rig.armR.rotation.x = 0.25 + Math.cos(elapsedSec * 11.2 + g.phase) * 0.08;
        } else {
          rig.armL.rotation.x = 0.16 + Math.sin(elapsedSec * 3.4 + g.phase) * 0.05;
          rig.armR.rotation.x = 0.16 + Math.cos(elapsedSec * 3.6 + g.phase) * 0.05;
        }
        rig.legLPivot.rotation.x = 0;
        rig.legRPivot.rotation.x = 0;
        rig.upper.position.y = 0.16 + Math.sin(elapsedSec * 1.8 + g.phase) * 0.008;
        if (this.audioPlaying) {
          rig.head.rotation.x = Math.sin(elapsedSec * 4.2 + g.phase) * 0.06;
          rig.head.rotation.z = Math.cos(elapsedSec * 2.1 + g.phase) * 0.03;
          rig.head.rotation.y = 0;
        } else {
          rig.head.rotation.set(0, 0, 0);
        }
        continue;
      }

      // Idle / break: close laptop; only run local random timers in solo/non-study mode
      rig.laptop.visible = false;
      if (!this.studyRoomMode) {
        g.idleTimer -= dt;
        if (g.idleTimer <= 0) {
          g.idleTimer = 10 + Math.random() * 10;
          const occupied = this.getOccupiedStudyGroups(g.userId);
          const candidates = STUDY_GUEST_STATIONS.filter(
            (st) => st.id !== g.stationId && !occupied.has(st.id) && !occupied.has(st.groupKey)
          );
          if (candidates.length > 0 && !this.reducedMotion) {
            const nextSt = candidates[Math.floor(Math.random() * candidates.length)];
            this.startGuestWalkTo(g, nextSt);
            continue;
          }
        }

        g.gestureTimer -= dt;
        if (g.gestureTimer <= 0) {
          const gesturePool = ['stretch', 'wave', 'read', 'relax'].filter((k) => k !== g.gesture);
          g.gesture = gesturePool[Math.floor(Math.random() * gesturePool.length)] || 'relax';
          g.gestureTimer = 4.5 + Math.random() * 4.0;
        }
      }

      if (g.gesture === 'stretch') {
        rig.book.visible = false;
        const lift = 2.2 + Math.sin(elapsedSec * 1.8 + g.phase) * 0.25;
        rig.armL.rotation.x = lift;
        rig.armR.rotation.x = lift;
        rig.upper.position.y = 0.16 + Math.abs(Math.sin(elapsedSec * 1.8 + g.phase)) * 0.02;
      } else if (g.gesture === 'wave') {
        rig.book.visible = false;
        rig.armL.rotation.x = 0.1;
        rig.armR.rotation.x = 1.9 + Math.sin(elapsedSec * 6.0 + g.phase) * 0.35;
        rig.upper.position.y = 0.16 + Math.sin(elapsedSec * 2.4 + g.phase) * 0.012;
      } else if (g.gesture === 'read') {
        rig.book.visible = true;
        rig.armL.rotation.x = 0.16 + Math.sin(elapsedSec * 2.0 + g.phase) * 0.05;
        rig.armR.rotation.x = 0.16 + Math.cos(elapsedSec * 2.2 + g.phase) * 0.06;
        rig.upper.position.y = 0.16 + Math.sin(elapsedSec * 1.8 + g.phase) * 0.008;
      } else {
        rig.book.visible = false;
        rig.armL.rotation.x = 0.12 + Math.sin(elapsedSec * 1.9 + g.phase) * 0.1;
        rig.armR.rotation.x = 0.12 - Math.sin(elapsedSec * 1.9 + g.phase) * 0.1;
        rig.upper.position.y = 0.16 + Math.sin(elapsedSec * 2.0 + g.phase) * 0.012;
      }

      if (g.station.seated) {
        rig.legLPivot.rotation.x = Math.sin(elapsedSec * 2.2 + g.phase) * 0.14;
        rig.legRPivot.rotation.x = -Math.sin(elapsedSec * 2.2 + g.phase) * 0.14;
      } else {
        rig.legLPivot.rotation.x = 0;
        rig.legRPivot.rotation.x = 0;
      }

      if (this.audioPlaying) {
        rig.head.rotation.x = Math.sin(elapsedSec * 4.2 + g.phase) * 0.06;
        rig.head.rotation.z = Math.cos(elapsedSec * 2.1 + g.phase) * 0.03;
        rig.head.rotation.y = Math.sin(elapsedSec * 0.9 + g.phase) * 0.16;
      } else {
        rig.head.rotation.set(
          Math.sin(elapsedSec * 1.3 + g.phase) * 0.06,
          Math.sin(elapsedSec * 0.9 + g.phase) * 0.28,
          0
        );
      }
    }

    this.steamCubes.forEach((cube, idx) => {
      const t = (elapsedSec * 0.55 + cube.userData.phase) % 1;
      cube.position.y = 1.2 + t * 0.34;
      cube.position.x = 0.62 + Math.sin(t * Math.PI * 2 + idx) * 0.035;
      const s = Math.sin(t * Math.PI);
      cube.scale.setScalar(Math.max(0.01, s));
    });

    this.plantLeaves.rotation.z = Math.sin(elapsedSec * 1.1) * 0.035;

    this.fairyBulbMats.forEach((mat, idx) => {
      const targetEmissive = this.activeFairyEmissive || cfg.fairyEmissive;
      if (targetEmissive > 0) {
        const twinkle = 0.75 + 0.25 * Math.sin(elapsedSec * 2.4 + idx * 1.3);
        mat.emissiveIntensity = targetEmissive * twinkle;
      } else {
        mat.emissiveIntensity = 0;
      }
    });

    if (this.activeCloudy && this.cloudClusters) {
      this.cloudClusters.forEach((cluster) => {
        const span = 2.6;
        const z = -1.4 + (((elapsedSec * cluster.userData.speed + cluster.userData.phase) % 1) * span);
        cluster.position.z = z;
      });
    }

    if (this.activeRain) {
      this.rainDrops.forEach((drop) => {
        const cycle = (elapsedSec * drop.userData.speed + drop.userData.offset) % 1;
        drop.position.y = 2.75 - cycle * 1.7;
        drop.position.z = drop.userData.baseZ - cycle * 0.35;
      });
    }

    if (this.activeSnow && this.snowFlakes) {
      this.snowFlakes.forEach((flake) => {
        const cycle = (elapsedSec * flake.userData.speed + flake.userData.offset) % 1;
        flake.position.y = 2.75 - cycle * 1.72;
        flake.position.z = flake.userData.baseZ + Math.sin(elapsedSec * 2.1 + flake.userData.offset * 5) * 0.11;
      });
    }

    if (this.autumnGroup && this.autumnGroup.visible && this.autumnLeaves) {
      this.autumnLeaves.forEach((leaf) => {
        const cycle = (elapsedSec * leaf.userData.speed + leaf.userData.offset) % 1;
        leaf.position.y = 2.65 - cycle * 1.65;
        leaf.position.z = leaf.userData.baseZ + Math.sin(elapsedSec * 1.7 + leaf.userData.offset * 4) * 0.16;
        leaf.rotation.x = elapsedSec * 1.5 + leaf.userData.offset;
      });
    }
  }

  render() {
    // 1. Color pass (clear alpha=0 so void pixels keep bgColor + shadowFloor alpha=0.22)
    this.shadowFloor.visible = true;
    this.scene.overrideMaterial = null;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(this.colorTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 2. Normal pass (hide shadowFloor & glowing/translucent VFX so they never get dark outlines)
    const prevSunbeam = this.sunbeamGroup.visible;
    const prevRain = this.rainGroup.visible;
    const prevSnow = this.snowGroup.visible;
    const prevCloud = this.cloudGroup.visible;
    const prevAutumn = this.autumnGroup.visible;
    const prevSleepZ = this.sleepZ.visible;
    this.shadowFloor.visible = false;
    this.fairyGroup.visible = false;
    this.steamGroup.visible = false;
    this.sleepZ.visible = false;
    this.sunbeamGroup.visible = false;
    this.rainGroup.visible = false;
    this.snowGroup.visible = false;
    this.cloudGroup.visible = false;
    this.autumnGroup.visible = false;

    this.scene.overrideMaterial = this.normalMaterial;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.setRenderTarget(this.normalTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    this.scene.overrideMaterial = null;
    this.shadowFloor.visible = true;
    this.fairyGroup.visible = true;
    this.steamGroup.visible = true;
    this.sleepZ.visible = prevSleepZ;
    this.sunbeamGroup.visible = prevSunbeam;
    this.rainGroup.visible = prevRain;
    this.snowGroup.visible = prevSnow;
    this.cloudGroup.visible = prevCloud;
    this.autumnGroup.visible = prevAutumn;

    // 3. Delicate 1px sel-out outline post-pass to screen
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
