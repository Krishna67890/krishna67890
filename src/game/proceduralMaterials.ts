import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createGroundTexture(
  baseHex: string,
  accentHex: string,
  pattern: 'grass' | 'pavement' | 'asphalt' | 'campus_pavers' | 'sports_turf',
  anisotropy = 4,
  repeatX = 20,
  repeatY = 20
): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'grass') {
    for (let i = 0; i < 3200; i++) {
      const x = (i * 97 + (i % 13) * 19) % size;
      const y = (i * 151 + (i % 7) * 23) % size;
      ctx.fillStyle =
        i % 3 === 0 ? accentHex : i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';
      ctx.fillRect(x, y, 3, 7);
    }
  } else if (pattern === 'sports_turf') {
    const stripeW = 64;
    for (let sx = 0; sx < size; sx += stripeW) {
      ctx.fillStyle = (sx / stripeW) % 2 === 0 ? baseHex : accentHex;
      ctx.fillRect(sx, 0, stripeW, size);
    }
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.beginPath();
    ctx.moveTo(18, size / 2);
    ctx.lineTo(size - 18, size / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 58, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pattern === 'asphalt') {
    for (let i = 0; i < 4200; i++) {
      const x = (i * 89) % size;
      const y = (i * 173) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(10, 0, 8, size);
    ctx.fillRect(size - 18, 0, 8, size);
    ctx.fillStyle = '#facc15';
    for (let y = 16; y < size; y += 64) {
      ctx.fillRect(size / 2 - 5, y, 10, 34);
    }
  } else if (pattern === 'campus_pavers') {
    const pw = 64;
    const ph = 32;
    for (let row = 0; row < size / ph; row++) {
      const offset = row % 2 === 0 ? 0 : pw / 2;
      for (let col = -1; col < size / pw + 1; col++) {
        const x = col * pw + offset;
        const y = row * ph;
        ctx.fillStyle = (row + col) % 3 === 0 ? accentHex : baseHex;
        ctx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x + 2, y + 2, pw - 4, 3);
      }
    }
  } else {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    const step = 64;
    for (let x = 0; x <= size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY, anisotropy, true);
}

export function createPooledAsphaltPbr(anisotropy = 4): PbrTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size);
  const [bCanvas, bCtx] = makeCanvas(size);
  const [rCanvas, rCtx] = makeCanvas(size);

  cCtx.fillStyle = '#1f2937';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4800; i++) {
    const x = (i * 89) % size;
    const y = (i * 173) % size;
    const bright = i % 2 === 0;
    cCtx.fillStyle = bright ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.16)';
    cCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = bright ? '#9e9e9e' : '#646464';
    bCtx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks & shoulder markings
  cCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  cCtx.fillRect(108, 0, 52, size);
  cCtx.fillRect(352, 0, 52, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(108, 0, 52, size);
  rCtx.fillRect(352, 0, 52, size);

  // Crisp edge lines & dashed yellow center
  cCtx.fillStyle = '#e2e8f0';
  cCtx.fillRect(12, 0, 10, size);
  cCtx.fillRect(size - 22, 0, 10, size);
  cCtx.fillStyle = '#facc15';
  for (let y = 14; y < size; y += 64) {
    cCtx.fillRect(size / 2 - 5, y, 10, 34);
  }

  return {
    map: finalizeTexture(cCanvas, 1, 1, anisotropy, true),
    bumpMap: finalizeTexture(bCanvas, 1, 1, anisotropy, false),
    roughnessMap: finalizeTexture(rCanvas, 1, 1, anisotropy, false),
  };
}

export function createTerracottaRoofTexture(anisotropy = 4, repeatX = 6, repeatY = 3): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(0, 0, size, size);
  const w = 32;
  const h = 32;
  for (let row = 0; row < size / h; row++) {
    for (let col = 0; col < size / w; col++) {
      const shade = ((row * 5 + col * 9) % 4) * 8;
      ctx.fillStyle = `rgb(${155 + shade}, ${54 + Math.floor(shade / 2)}, ${24})`;
      ctx.fillRect(col * w + 2, row * h + 2, w - 4, h - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(col * w + 2, row * h + 2, 4, h - 4);
    }
  }
  return finalizeTexture(canvas, repeatX, repeatY, anisotropy, true);
}

export function createBuildingFacadePbr(
  style:
    | 'stucco_ochre'
    | 'kkwagh_brick'
    | 'urban_concrete'
    | 'hal_plaster'
    | 'bcs_facade'
    | 'matoshri_stone'
    | 'classroom_tile',
  anisotropy = 4,
  repeatX = 3,
  repeatY = 2
): PbrTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size);
  const [bCanvas, bCtx] = makeCanvas(size);
  const [rCanvas, rCtx] = makeCanvas(size);

  if (style === 'kkwagh_brick') {
    cCtx.fillStyle = '#9b3d2f';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#b8b8b8';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(0, 0, size, size);

    const bw = 64;
    const bh = 28;
    for (let row = 0; row < size / bh + 1; row++) {
      const offset = row % 2 === 0 ? 0 : bw / 2;
      for (let col = -1; col < size / bw + 1; col++) {
        const x = col * bw + offset;
        const y = row * bh;
        const shade = ((row * 7 + col * 13) % 5) * 6;
        cCtx.fillStyle = `rgb(${150 + shade}, ${64 + Math.floor(shade / 2)}, ${48 + Math.floor(shade / 3)})`;
        cCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        bCtx.fillStyle = '#ffffff';
        bCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        cCtx.fillStyle = '#cbd5e1';
        cCtx.fillRect(x, y, bw, 2);
        cCtx.fillRect(x, y, 2, bh);
        bCtx.fillStyle = '#404040';
        bCtx.fillRect(x, y, bw, 2);
        bCtx.fillRect(x, y, 2, bh);
      }
    }
  } else if (style === 'classroom_tile') {
    cCtx.fillStyle = '#d6cfc2';
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#d0d0d0';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#909090';
    rCtx.fillRect(0, 0, size, size);
    const step = 64;
    for (let x = 0; x < size; x += step) {
      for (let y = 0; y < size; y += step) {
        cCtx.fillStyle = (x / step + y / step) % 2 === 0 ? '#dbd4c7' : '#cfc7b8';
        cCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
        bCtx.fillStyle = '#606060';
        bCtx.fillRect(x, y, step, 2);
        bCtx.fillRect(x, y, 2, step);
      }
    }
  } else {
    const baseColor =
      style === 'stucco_ochre'
        ? '#f3ddb3'
        : style === 'urban_concrete'
          ? '#d6dce5'
          : style === 'hal_plaster'
            ? '#efe6d8'
            : style === 'bcs_facade'
              ? '#dbe4f0'
              : '#e6dfd3';
    cCtx.fillStyle = baseColor;
    cCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = style === 'urban_concrete' ? '#b8b8b8' : '#cfcfcf';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3600; i++) {
      const x = (i * 103) % size;
      const y = (i * 167) % size;
      const alpha = i % 2 === 0 ? 0.045 : 0.035;
      cCtx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(30,41,59,${alpha})`;
      cCtx.fillRect(x, y, 3, 3);
      bCtx.fillStyle = i % 2 === 0 ? '#989898' : '#686868';
      bCtx.fillRect(x, y, 2, 2);
    }
    if (style === 'matoshri_stone' || style === 'urban_concrete' || style === 'hal_plaster' || style === 'bcs_facade') {
      cCtx.strokeStyle = style === 'hal_plaster' ? 'rgba(180, 83, 9, 0.18)' : 'rgba(71, 85, 105, 0.24)';
      cCtx.lineWidth = 2;
      for (let y = 0; y <= size; y += 128) {
        cCtx.beginPath();
        cCtx.moveTo(0, y);
        cCtx.lineTo(size, y);
        cCtx.stroke();
        bCtx.fillStyle = '#454545';
        bCtx.fillRect(0, y, size, 2);
      }
      if (style === 'matoshri_stone') {
        for (let x = 0; x <= size; x += 128) {
          cCtx.beginPath();
          cCtx.moveTo(x, 0);
          cCtx.lineTo(x, size);
          cCtx.stroke();
        }
      }
    }
  }

  return {
    map: finalizeTexture(cCanvas, repeatX, repeatY, anisotropy, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, anisotropy, false),
    roughnessMap: finalizeTexture(rCanvas, repeatX, repeatY, anisotropy, false),
  };
}

export function createCitySkylineTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, size, size);

  // Architectural floor bands & glass window bays for instanced city buildings
  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, r * rowH, size, 6);
    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 14;
      const wy = r * rowH + 14;
      const ww = colW - 28;
      const wh = rowH - 24;
      ctx.fillStyle = (r * 3 + c) % 5 === 0 ? '#1e3a5f' : '#0f2744';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fillRect(wx + 3, wy + 3, ww - 6, 8);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }
  return finalizeTexture(canvas, 1, 2, anisotropy, true);
}

export function createWindowMullionTexture(anisotropy = 4, isLit = false): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = isLit ? '#1e3a5f' : '#0f2744';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, isLit ? 'rgba(253,230,138,0.45)' : 'rgba(186,230,253,0.45)');
  grad.addColorStop(0.5, 'rgba(56,189,248,0.18)');
  grad.addColorStop(1, 'rgba(15,23,42,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(10, 10, size - 20, size - 20);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return finalizeTexture(canvas, 1, 1, anisotropy, true);
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgHex = '#0f172a',
  borderHex = '#00ff88',
  textHex = '#f8fafc'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = borderHex;
  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 68, canvas.width - 56);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.fillText(title, canvas.width / 2, 138, canvas.width - 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCompactNameplateTexture(
  name: string,
  role: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = 'rgba(8, 13, 24, 0.88)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 104, 18);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.fillText(name, 256, 58, 456);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText(role.toUpperCase(), 256, 94, 456);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChalkboardTexture(heading: string, line1: string, line2: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#143828';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, canvas.width - 18, canvas.height - 18);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 30px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(heading, canvas.width / 2, 84, canvas.width - 72);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '22px "JetBrains Mono", monospace';
  ctx.fillText(line1, canvas.width / 2, 160, canvas.width - 72);
  ctx.fillStyle = '#86efac';
  ctx.fillText(line2, canvas.width / 2, 218, canvas.width - 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWhiteboardTexture(heading: string, line1: string, line2: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, canvas.width - 14, canvas.height - 14);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(heading, canvas.width / 2, 84, canvas.width - 72);

  ctx.fillStyle = '#1d4ed8';
  ctx.font = '22px "JetBrains Mono", monospace';
  ctx.fillText(line1, canvas.width / 2, 160, canvas.width - 72);
  ctx.fillStyle = '#059669';
  ctx.fillText(line2, canvas.width / 2, 218, canvas.width - 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNoticeBoardTexture(heading: string, lines: string[], accentHex = '#f59e0b'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(heading, canvas.width / 2, 56, canvas.width - 48);

  lines.slice(0, 4).forEach((line, idx) => {
    const y = 96 + idx * 52;
    ctx.fillStyle = idx % 2 === 0 ? '#fef3c7' : '#e0f2fe';
    ctx.fillRect(36, y, canvas.width - 72, 38);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(line, canvas.width / 2, y + 25, canvas.width - 96);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function applyWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  uTime: { value: number },
  amplitude = 0.08
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uTime;
    shader.uniforms.uWindAmp = { value: amplitude };
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindAmp;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayWeight = max(0.0, transformed.y + 1.0);
        transformed.x += sin(uWindTime * 1.65 + transformed.y * 1.3 + transformed.z * 0.9) * uWindAmp * swayWeight;
        transformed.z += cos(uWindTime * 1.35 + transformed.x * 0.8) * (uWindAmp * 0.65) * swayWeight;`
      );
  };
  mat.customProgramCacheKey = () => `wind_sway_${amplitude.toFixed(2)}`;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRoadLanePbr(anisotropy = 4, lanes = 2, hasMedian = false): PbrTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size);
  const [bCanvas, bCtx] = makeCanvas(size);
  const [rCanvas, rCtx] = makeCanvas(size);

  cCtx.fillStyle = '#242b35';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#bdbdbd';
  rCtx.fillRect(0, 0, size, size);

  // Subtle asphalt aggregate & tire-wear tracks
  for (let i = 0; i < 6500; i++) {
    const x = (i * 131 + (i % 29) * 19) % size;
    const y = (i * 97 + (i % 43) * 13) % size;
    const bright = i % 3 === 0 ? 48 : i % 3 === 1 ? 30 : 40;
    cCtx.fillStyle = `rgb(${bright},${bright + 4},${bright + 10})`;
    cCtx.fillRect(x, y, 2, 2);
    bCtx.fillStyle = i % 2 === 0 ? '#969696' : '#6a6a6a';
    bCtx.fillRect(x, y, 2, 2);
  }

  // Subtle darker tire-polished tracks in lane centers
  const laneCount = Math.max(2, lanes);
  const laneW = size / laneCount;
  for (let l = 0; l < laneCount; l++) {
    const cx = (l + 0.5) * laneW;
    cCtx.fillStyle = 'rgba(15, 20, 28, 0.24)';
    cCtx.fillRect(cx - laneW * 0.24, 0, laneW * 0.14, size);
    cCtx.fillRect(cx + laneW * 0.1, 0, laneW * 0.14, size);
    rCtx.fillStyle = '#929292';
    rCtx.fillRect(cx - laneW * 0.24, 0, laneW * 0.14, size);
    rCtx.fillRect(cx + laneW * 0.1, 0, laneW * 0.14, size);
  }

  // Crisp white shoulder edge lines
  cCtx.fillStyle = '#e2e8f0';
  cCtx.fillRect(14, 0, 8, size);
  cCtx.fillRect(size - 22, 0, 8, size);

  // Center line (double amber on divided arterials/highways, dashed white on 2-lane)
  if (hasMedian || laneCount >= 4) {
    cCtx.fillStyle = '#f59e0b';
    cCtx.fillRect(size / 2 - 9, 0, 6, size);
    cCtx.fillRect(size / 2 + 3, 0, 6, size);
    if (laneCount >= 4) {
      cCtx.fillStyle = '#f8fafc';
      for (const lx of [size * 0.25, size * 0.75]) {
        for (let y = 16; y < size; y += 96) {
          cCtx.fillRect(lx - 3, y, 6, 48);
        }
      }
    }
  } else {
    cCtx.fillStyle = '#f8fafc';
    for (let y = 16; y < size; y += 96) {
      cCtx.fillRect(size / 2 - 4, y, 8, 48);
    }
  }

  return {
    map: finalizeTexture(cCanvas, 1, 1, anisotropy, true),
    bumpMap: finalizeTexture(bCanvas, 1, 1, anisotropy, false),
    roughnessMap: finalizeTexture(rCanvas, 1, 1, anisotropy, false),
  };
}

export function createZebraCrosswalkTexture(anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Stop line on one edge + bright zebra bars
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.fillRect(8, 4, w - 16, 12);
  const bars = 9;
  const gap = w / bars;
  for (let i = 0; i < bars; i++) {
    ctx.fillRect(i * gap + gap * 0.18, 26, gap * 0.64, h - 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createManholeTexture(anisotropy = 4): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  for (let r = -3; r <= 3; r++) {
    ctx.fillRect(24, 62 + r * 12, 80, 5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

