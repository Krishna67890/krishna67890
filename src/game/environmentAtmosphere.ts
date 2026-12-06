import * as THREE from 'three';
import { GraphicsQualityTier, WeatherMode } from '../types/game';

export type AtmospherePreset = 'morning' | 'daylight' | 'golden_hour' | 'evening';

interface AtmosphereColors {
  top: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  cloudTint: number;
  cloudOpacity: number;
  fogColor: THREE.Color;
  exposure: number;
  starOpacity: number;
}

function getAtmospherePalette(preset: AtmospherePreset): AtmosphereColors {
  switch (preset) {
    case 'morning':
      return {
        top: new THREE.Color('#2563eb'),
        horizon: new THREE.Color('#fde6c4'),
        sunColor: new THREE.Color('#fff0d4'),
        sunDir: new THREE.Vector3(0.55, 0.48, 0.68).normalize(),
        sunIntensity: 1.85,
        hemiSky: 0xdbeafe,
        hemiGround: 0x4b533e,
        hemiIntensity: 0.78,
        rimColor: 0x93c5fd,
        rimIntensity: 0.45,
        cloudTint: 0xfff8ed,
        cloudOpacity: 0.85,
        fogColor: new THREE.Color('#dce9f5'),
        exposure: 1.08,
        starOpacity: 0.0,
      };
    case 'golden_hour':
      return {
        top: new THREE.Color('#1e3a5f'),
        horizon: new THREE.Color('#f4a261'),
        sunColor: new THREE.Color('#ffbe76'),
        sunDir: new THREE.Vector3(-0.68, 0.26, 0.68).normalize(),
        sunIntensity: 2.0,
        hemiSky: 0xfed7aa,
        hemiGround: 0x3b302a,
        hemiIntensity: 0.65,
        rimColor: 0xfdba74,
        rimIntensity: 0.55,
        cloudTint: 0xffd7b5,
        cloudOpacity: 0.88,
        fogColor: new THREE.Color('#dfa87e'),
        exposure: 1.02,
        starOpacity: 0.15,
      };
    case 'evening':
      return {
        top: new THREE.Color('#090f1f'),
        horizon: new THREE.Color('#334155'),
        sunColor: new THREE.Color('#94a3b8'),
        sunDir: new THREE.Vector3(-0.4, 0.42, -0.75).normalize(),
        sunIntensity: 0.85,
        hemiSky: 0x64748b,
        hemiGround: 0x1e293b,
        hemiIntensity: 0.58,
        rimColor: 0x38bdf8,
        rimIntensity: 0.62,
        cloudTint: 0x475569,
        cloudOpacity: 0.68,
        fogColor: new THREE.Color('#1e293b'),
        exposure: 0.96,
        starOpacity: 0.85,
      };
    case 'daylight':
    default:
      return {
        top: new THREE.Color('#1d4ed8'),
        horizon: new THREE.Color('#c7e4ff'),
        sunColor: new THREE.Color('#fff9e8'),
        sunDir: new THREE.Vector3(0.42, 0.78, 0.46).normalize(),
        sunIntensity: 2.1,
        hemiSky: 0xe0f2fe,
        hemiGround: 0x47553f,
        hemiIntensity: 0.85,
        rimColor: 0xbae6fd,
        rimIntensity: 0.42,
        cloudTint: 0xffffff,
        cloudOpacity: 0.9,
        fogColor: new THREE.Color('#c6dff7'),
        exposure: 1.05,
        starOpacity: 0.0,
      };
  }
}

export interface EnvironmentAtmosphere {
  group: THREE.Group;
  hemiLight: THREE.HemisphereLight;
  sunLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  isNightMode: () => boolean;
  isRaining: () => boolean;
  getRainIntensity: () => number;
  setWeather: (mode: WeatherMode, elapsed: number) => void;
  applyPreset: (preset: AtmospherePreset, fogDensity: number, scene: THREE.Scene, renderer: THREE.WebGLRenderer) => void;
  applyAutoCycle: (elapsed: number, fogDensity: number, scene: THREE.Scene, renderer: THREE.WebGLRenderer) => void;
  applyQualityTier: (
    tier: GraphicsQualityTier,
    isSoftwareGl: boolean,
    shadowsEnabled: boolean,
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera
  ) => void;
  update: (elapsed: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

export function createEnvironmentAtmosphere(initialPreset: AtmospherePreset): EnvironmentAtmosphere {
  const group = new THREE.Group();
  const palette = getAtmospherePalette(initialPreset);
  let currentNight = initialPreset === 'evening';
  let weatherMode: WeatherMode = 'auto';
  let rainIntensity = 0;
  let cloudOvercast = 0;
  let maxRainParticles = 900;

  // 1. Custom GLSL Atmospheric Sky Dome sized for the full continuous Nashik city
  const skyUniforms = {
    uTopColor: { value: palette.top.clone() },
    uHorizonColor: { value: palette.horizon.clone() },
    uSunColor: { value: palette.sunColor.clone() },
    uSunDir: { value: palette.sunDir.clone() },
  };

  const skyGeo = new THREE.SphereGeometry(1850, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float horizonBlend = pow(1.0 - h, 2.35);
        vec3 sky = mix(uTopColor, uHorizonColor, horizonBlend);
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunAmt, 24.0) * 0.45 + pow(sunAmt, 380.0) * 1.15;
        sky += uSunColor * sunGlow;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -10;
  group.add(skyDome);

  // 1b. Starfield dome for evening/night phases
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.5) % 360) * (Math.PI / 180);
    const phi = Math.acos(0.15 + ((i * 73) % 85) / 100);
    const r = 1650;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 5.5,
    transparent: true,
    opacity: palette.starOpacity,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // 2. Drifting Instanced 3D Cloud Clusters across Nashik skyline
  const cloudCount = 34;
  const puffPerCloud = 3;
  const totalPuffs = cloudCount * puffPerCloud;
  const cloudGeo = new THREE.DodecahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: palette.cloudTint,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: palette.cloudOpacity,
  });
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, totalPuffs);
  const cloudData: Array<{ baseAngle: number; radius: number; y: number; speed: number; sx: number; sy: number; sz: number }> = [];
  for (let i = 0; i < cloudCount; i++) {
    const baseAngle = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.14;
    const radius = 380 + (i % 6) * 95;
    const y = 95 + (i % 5) * 16;
    const speed = 0.004 + (i % 3) * 0.0018;
    for (let p = 0; p < puffPerCloud; p++) {
      cloudData.push({
        baseAngle: baseAngle + (p - 1) * 0.045,
        radius: radius + (p === 1 ? -14 : 10),
        y: y + (p === 1 ? 6 : 0),
        speed,
        sx: p === 1 ? 34 : 22,
        sy: p === 1 ? 12 : 9,
        sz: p === 1 ? 26 : 16,
      });
    }
  }
  const dummy = new THREE.Object3D();
  cloudData.forEach((c, idx) => {
    dummy.position.set(Math.cos(c.baseAngle) * c.radius, c.y, Math.sin(c.baseAngle) * c.radius);
    dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix();
    clouds.setMatrixAt(idx, dummy.matrix);
  });
  clouds.instanceMatrix.needsUpdate = true;
  clouds.computeBoundingSphere();
  group.add(clouds);

  // 3. Distant Sahyadri / Pandavleni / Anjaneri Hills Ring surrounding Nashik City
  const hillCount = 42;
  const hillGeo = new THREE.ConeGeometry(1, 1, 7);
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d44,
    roughness: 0.94,
    metalness: 0.02,
  });
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
  for (let i = 0; i < hillCount; i++) {
    const angle = (i / hillCount) * Math.PI * 2;
    const dist = 1090 + (i % 4) * 55;
    const width = 170 + (i % 5) * 40;
    const height = 64 + (i % 6) * 24;
    dummy.position.set(Math.cos(angle) * dist, height * 0.42 - 3, Math.sin(angle) * dist);
    dummy.rotation.set(0, angle + i * 0.4, 0);
    dummy.scale.set(width, height, width * 0.72);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
  }
  hills.instanceMatrix.needsUpdate = true;
  hills.computeBoundingSphere();
  group.add(hills);

  // 3b. Pooled Weather Rain Particles (following player camera)
  const totalRainPool = 1400;
  const rainPositions = new Float32Array(totalRainPool * 3);
  for (let i = 0; i < totalRainPool; i++) {
    rainPositions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 76;
    rainPositions[i * 3 + 1] = ((i * 29) % 100) / 100 * 32;
    rainPositions[i * 3 + 2] = (((i * 137) % 100) / 100 - 0.5) * 76;
  }
  const rainGeo = new THREE.BufferGeometry();
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainPosAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainPosAttr);
  rainGeo.setDrawRange(0, 0);
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.24,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  rainPoints.visible = false;
  group.add(rainPoints);

  // 4. Physically Grounded Sunlight + Hemisphere + Rim Lighting Rig
  const hemiLight = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiIntensity);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(palette.sunColor, palette.sunIntensity);
  sunLight.position.copy(palette.sunDir).multiplyScalar(110);
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 310;
  const sBound = 92;
  sunLight.shadow.camera.left = -sBound;
  sunLight.shadow.camera.right = sBound;
  sunLight.shadow.camera.top = sBound;
  sunLight.shadow.camera.bottom = -sBound;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.025;
  group.add(sunLight);
  group.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(palette.rimColor, palette.rimIntensity);
  rimLight.position.copy(palette.sunDir).multiplyScalar(-55);
  rimLight.position.y = 28;
  group.add(rimLight);

  const setWeather: EnvironmentAtmosphere['setWeather'] = (mode, elapsed) => {
    weatherMode = mode;
    if (mode === 'clear') {
      rainIntensity = 0;
      cloudOvercast = 0;
    } else if (mode === 'cloudy') {
      rainIntensity = 0;
      cloudOvercast = 0.65;
    } else if (mode === 'rain') {
      rainIntensity = 1.0;
      cloudOvercast = 1.0;
    } else {
      // Auto cycle: gently alternates clear -> cloudy -> monsoon shower across ~3 min
      const wCycle = (elapsed / 180) % 1;
      if (wCycle < 0.55) {
        rainIntensity = 0;
        cloudOvercast = 0.1;
      } else if (wCycle < 0.75) {
        rainIntensity = 0;
        cloudOvercast = 0.7;
      } else {
        rainIntensity = 0.85;
        cloudOvercast = 1.0;
      }
    }
  };

  const applyColors = (
    p: AtmosphereColors,
    fogDensity: number,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer
  ) => {
    const dim = 1 - cloudOvercast * 0.28;
    skyUniforms.uTopColor.value.copy(p.top).multiplyScalar(dim);
    skyUniforms.uHorizonColor.value.copy(p.horizon).multiplyScalar(1 - cloudOvercast * 0.16);
    skyUniforms.uSunColor.value.copy(p.sunColor);
    skyUniforms.uSunDir.value.copy(p.sunDir);

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity * (1 - cloudOvercast * 0.15);

    sunLight.color.copy(p.sunColor);
    sunLight.intensity = p.sunIntensity * (1 - cloudOvercast * 0.45);

    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = p.rimIntensity;

    cloudMat.color.setHex(p.cloudTint).multiplyScalar(1 - cloudOvercast * 0.34);
    cloudMat.opacity = Math.min(0.96, p.cloudOpacity + cloudOvercast * 0.12);
    starMat.opacity = p.starOpacity * (1 - cloudOvercast * 0.85);

    const effFog = fogDensity * (1 + cloudOvercast * 0.32);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(skyUniforms.uHorizonColor.value);
    } else {
      scene.background = skyUniforms.uHorizonColor.value.clone();
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(p.fogColor).multiplyScalar(1 - cloudOvercast * 0.18);
      scene.fog.density = effFog;
    } else {
      scene.fog = new THREE.FogExp2(p.fogColor.getHex(), effFog);
    }
    renderer.toneMappingExposure = p.exposure * (1 - cloudOvercast * 0.08);
    currentNight = p.starOpacity > 0.35;
  };

  const applyPreset: EnvironmentAtmosphere['applyPreset'] = (preset, fogDensity, scene, renderer) => {
    const p = getAtmospherePalette(preset);
    applyColors(p, fogDensity, scene, renderer);
  };

  const cyclePresets: AtmospherePreset[] = ['morning', 'daylight', 'golden_hour', 'evening'];
  const cTop = new THREE.Color();
  const cHor = new THREE.Color();
  const cSun = new THREE.Color();
  const cFog = new THREE.Color();
  const cHemiSky = new THREE.Color();
  const cHemiGround = new THREE.Color();
  const cCloud = new THREE.Color();
  const vDir = new THREE.Vector3();

  const applyAutoCycle: EnvironmentAtmosphere['applyAutoCycle'] = (
    elapsed,
    fogDensity,
    scene,
    renderer
  ) => {
    // Full Nashik day cycle every 240 seconds (4 minutes), starting at morning -> daylight
    const phase = ((elapsed / 240) * 4 + 0.65) % 4;
    const idxA = Math.floor(phase) % 4;
    const idxB = (idxA + 1) % 4;
    const t = phase - Math.floor(phase);
    const a = getAtmospherePalette(cyclePresets[idxA]);
    const b = getAtmospherePalette(cyclePresets[idxB]);

    cTop.copy(a.top).lerp(b.top, t);
    cHor.copy(a.horizon).lerp(b.horizon, t);
    cSun.copy(a.sunColor).lerp(b.sunColor, t);
    cFog.copy(a.fogColor).lerp(b.fogColor, t);
    vDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();

    const dim = 1 - cloudOvercast * 0.28;
    skyUniforms.uTopColor.value.copy(cTop).multiplyScalar(dim);
    skyUniforms.uHorizonColor.value.copy(cHor).multiplyScalar(1 - cloudOvercast * 0.16);
    skyUniforms.uSunColor.value.copy(cSun);
    skyUniforms.uSunDir.value.copy(vDir);

    cHemiSky.setHex(b.hemiSky);
    cHemiGround.setHex(b.hemiGround);
    cCloud.setHex(b.cloudTint);
    hemiLight.color.setHex(a.hemiSky).lerp(cHemiSky, t);
    hemiLight.groundColor.setHex(a.hemiGround).lerp(cHemiGround, t);
    hemiLight.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t) * (1 - cloudOvercast * 0.15);

    sunLight.color.copy(cSun);
    sunLight.intensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t) * (1 - cloudOvercast * 0.45);

    cloudMat.color
      .setHex(a.cloudTint)
      .lerp(cCloud, t)
      .multiplyScalar(1 - cloudOvercast * 0.34);
    cloudMat.opacity = Math.min(0.96, THREE.MathUtils.lerp(a.cloudOpacity, b.cloudOpacity, t) + cloudOvercast * 0.12);
    const starOp = THREE.MathUtils.lerp(a.starOpacity, b.starOpacity, t) * (1 - cloudOvercast * 0.85);
    starMat.opacity = starOp;
    currentNight = starOp > 0.3;

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(skyUniforms.uHorizonColor.value);
    } else {
      scene.background = skyUniforms.uHorizonColor.value.clone();
    }
    const effFog = fogDensity * (1 + cloudOvercast * 0.32);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(cFog).multiplyScalar(1 - cloudOvercast * 0.18);
      scene.fog.density = effFog;
    } else {
      scene.fog = new THREE.FogExp2(cFog.getHex(), effFog);
    }
    renderer.toneMappingExposure = THREE.MathUtils.lerp(a.exposure, b.exposure, t) * (1 - cloudOvercast * 0.08);
  };

  const applyQualityTier: EnvironmentAtmosphere['applyQualityTier'] = (
    tier,
    isSoftwareGl,
    shadowsEnabled,
    renderer,
    camera
  ) => {
    const dpr = window.devicePixelRatio || 1;
    let targetRatio = 1;
    let shadowDim = 1024;
    let farPlane = 900;
    let visibleClouds = totalPuffs;

    if (tier === 'low') {
      targetRatio = 1;
      shadowDim = 512;
      farPlane = 540;
      visibleClouds = 42;
      hills.count = 20;
      maxRainParticles = 220;
    } else if (tier === 'medium') {
      targetRatio = Math.min(dpr, 1.25);
      shadowDim = 1024;
      farPlane = 820;
      visibleClouds = 66;
      hills.count = 30;
      maxRainParticles = 520;
    } else if (tier === 'high') {
      targetRatio = Math.min(dpr, 1.75);
      shadowDim = 2048;
      farPlane = 1200;
      visibleClouds = 84;
      hills.count = hillCount;
      maxRainParticles = 950;
    } else {
      targetRatio = Math.min(dpr, 2.0);
      shadowDim = 2048;
      farPlane = 1650;
      visibleClouds = totalPuffs;
      hills.count = hillCount;
      maxRainParticles = totalRainPool;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : targetRatio);
    const useShadows = !isSoftwareGl && shadowsEnabled && tier !== 'low';
    renderer.shadowMap.enabled = useShadows;
    sunLight.castShadow = useShadows;
    if (sunLight.shadow.mapSize.x !== shadowDim) {
      sunLight.shadow.mapSize.set(shadowDim, shadowDim);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }

    clouds.count = visibleClouds;
    camera.far = farPlane;
    camera.updateProjectionMatrix();
  };

  let lastRainTime = 0;

  const update: EnvironmentAtmosphere['update'] = (elapsed, playerX, playerZ) => {
    if (weatherMode === 'auto') {
      setWeather('auto', elapsed);
    }

    skyDome.position.set(playerX, 0, playerZ);
    stars.position.set(playerX, 0, playerZ);
    sunLight.target.position.set(playerX, 0, playerZ);
    sunLight.position.set(
      playerX + skyUniforms.uSunDir.value.x * 110,
      skyUniforms.uSunDir.value.y * 110,
      playerZ + skyUniforms.uSunDir.value.z * 110
    );

    const activeCloudCount = clouds.count;
    for (let idx = 0; idx < activeCloudCount; idx++) {
      const c = cloudData[idx];
      const a = c.baseAngle + elapsed * c.speed;
      dummy.position.set(Math.cos(a) * c.radius, c.y, Math.sin(a) * c.radius);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(c.sx, c.sy, c.sz);
      dummy.updateMatrix();
      clouds.setMatrixAt(idx, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;

    const dtRain = Math.max(0.008, Math.min(0.05, elapsed - lastRainTime || 0.016));
    lastRainTime = elapsed;
    if (rainIntensity > 0.05) {
      const count = Math.floor(maxRainParticles * rainIntensity);
      rainPoints.visible = true;
      rainPoints.position.set(playerX, 0, playerZ);
      rainMat.opacity = 0.48 * rainIntensity;
      for (let i = 0; i < count; i++) {
        let py = rainPositions[i * 3 + 1] - 28 * dtRain;
        if (py < 0) py = 30 + (i % 4);
        rainPositions[i * 3 + 1] = py;
      }
      rainPosAttr.needsUpdate = true;
      rainGeo.setDrawRange(0, count);
    } else {
      rainPoints.visible = false;
      rainGeo.setDrawRange(0, 0);
    }
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    cloudGeo.dispose();
    cloudMat.dispose();
    hillGeo.dispose();
    hillMat.dispose();
    rainGeo.dispose();
    rainMat.dispose();
  };

  return {
    group,
    hemiLight,
    sunLight,
    rimLight,
    isNightMode: () => currentNight,
    isRaining: () => rainIntensity > 0.2,
    getRainIntensity: () => rainIntensity,
    setWeather,
    applyPreset,
    applyAutoCycle,
    applyQualityTier,
    update,
    dispose,
  };
}
