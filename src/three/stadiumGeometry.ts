import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BOWL_BAYS,
  STADIUM_DIMS,
  getBowlPerimeterLength,
  sampleBowlPoint,
  sampleRoofHeight,
} from '../data/stadiumLayout';

export interface StadiumSceneBuildOptions {
  stadiumName: string;
  ribbonText: string;
  homeCode: string;
  awayCode: string;
}

export interface StadiumGeometryHandles {
  group: THREE.Group;
  ledRibbonTexture: THREE.CanvasTexture;
  perimeterAdTexture: THREE.CanvasTexture;
  floodlightMat: THREE.MeshStandardMaterial;
  rooftopSignMat: THREE.MeshBasicMaterial;
  innerSignMat: THREE.MeshBasicMaterial;
  bollardBulbMat: THREE.MeshBasicMaterial;
  facadeGlowMat: THREE.MeshBasicMaterial;
  cornerFlagMeshes: THREE.Mesh[];
  dispose: () => void;
}

/**
 * Create a closed 360-degree swept quad strip along the rounded-rectangle stadium curve.
 * Winding: (t0, p0) -> (t1, p0) -> (t1, p1) -> (t0, p1)
 * Normal direction = Tangent x (p1 - p0):
 *  - Horizontal top (d0 < d1, same y): UP (+Y)
 *  - Horizontal bottom (d0 > d1, same y): DOWN (-Y)
 *  - Inner vertical face (y0 < y1, same d): INWARD (-N, toward pitch)
 *  - Outer vertical face (y0 > y1, same d): OUTWARD (+N, away from pitch)
 */
function createLoopStrip(
  d0: number,
  y0: number,
  d1: number,
  y1: number,
  segments = 192,
  uRepeatPerMeter = 0.05
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const midD = (d0 + d1) * 0.5;
  let arcAccum = 0;
  let prevX = 0;
  let prevZ = 0;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p0 = sampleBowlPoint(t, d0);
    const p1 = sampleBowlPoint(t, d1);
    const pm = sampleBowlPoint(t, midD);

    if (i > 0) {
      arcAccum += Math.hypot(pm.x - prevX, pm.z - prevZ);
    }
    prevX = pm.x;
    prevZ = pm.z;

    const u = arcAccum * uRepeatPerMeter;

    // Vertex 2*i: p0, Vertex 2*i+1: p1
    positions.push(p0.x, y0, p0.z);
    uvs.push(u, 0);

    positions.push(p1.x, y1, p1.z);
    uvs.push(u, 1);

    if (i < segments) {
      const a = i * 2;
      const b = (i + 1) * 2;
      const c = (i + 1) * 2 + 1;
      const d = i * 2 + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a closed rounded-rectangle flat filled surface (e.g., turf apron, exterior promenade).
 */
function createRoundedRectShape(halfX: number, halfZ: number, radius: number): THREE.Shape {
  const r = Math.min(radius, halfX, halfZ);
  const shape = new THREE.Shape();
  shape.moveTo(-halfX + r, -halfZ);
  shape.lineTo(halfX - r, -halfZ);
  shape.quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + r);
  shape.lineTo(halfX, halfZ - r);
  shape.quadraticCurveTo(halfX, halfZ, halfX - r, halfZ);
  shape.lineTo(-halfX + r, halfZ);
  shape.quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - r);
  shape.lineTo(-halfX, -halfZ + r);
  shape.quadraticCurveTo(-halfX, -halfZ, -halfX + r, -halfZ);
  return shape;
}

/**
 * High-resolution lush football pitch texture with FIFA markings, penalty arcs, corner arcs, and micro turf grain.
 */
function createDetailedPitchTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base deep rich stadium grass
  ctx.fillStyle = '#235e31';
  ctx.fillRect(0, 0, w, h);

  // Subtle alternating mowed grass stripes (18 bands along pitch length)
  const stripeCount = 18;
  const stripeW = w / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b6f39' : '#246032';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, h);
  }

  // Faint transverse mowing sheen (10 horizontal bands for authentic turf texture)
  const hStripes = 10;
  const hStep = h / hStripes;
  for (let j = 0; j < hStripes; j++) {
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255, 255, 255, 0.028)' : 'rgba(0, 0, 0, 0.025)';
    ctx.fillRect(0, j * hStep, w, hStep);
  }

  // Subtle organic turf grain speckles (deterministic pseudo-random)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 18000; i++) {
    const gx = rand() * w;
    const gy = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(180, 240, 170, 0.035)' : 'rgba(10, 35, 16, 0.045)';
    ctx.fillRect(gx, gy, 3, 2);
  }

  // Soft vignette darkening very slightly at touchline margins
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.62);
  vig.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
  vig.addColorStop(1, 'rgba(0, 12, 6, 0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // FIFA regulation pitch markings scaled cleanly inside canvas (105m x 68m)
  const marginX = 40;
  const marginY = 34;
  const pw = w - marginX * 2;
  const ph = h - marginY * 2;
  const pxPerMeterX = pw / STADIUM_DIMS.pitchLength;
  const pxPerMeterY = ph / STADIUM_DIMS.pitchWidth;
  const pxPerMeter = (pxPerMeterX + pxPerMeterY) * 0.5;

  ctx.strokeStyle = 'rgba(246, 252, 248, 0.94)';
  ctx.fillStyle = 'rgba(246, 252, 248, 0.95)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'square';

  // Outer touchlines & goal lines
  ctx.strokeRect(marginX, marginY, pw, ph);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(w / 2, marginY);
  ctx.lineTo(w / 2, marginY + ph);
  ctx.stroke();

  // Center circle (r = 9.15m) & center spot
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 9.15 * pxPerMeter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty areas (16.5m x 40.32m) and 6-yard boxes (5.5m x 18.32m)
  const penW = 16.5 * pxPerMeterX;
  const penH = 40.32 * pxPerMeterY;
  const penY = (h - penH) / 2;

  const sixW = 5.5 * pxPerMeterX;
  const sixH = 18.32 * pxPerMeterY;
  const sixY = (h - sixH) / 2;

  const spotDist = 11.0 * pxPerMeterX;
  const arcRadius = 9.15 * pxPerMeter;
  // Angle where penalty arc meets edge of 18-yard box (16.5 - 11 = 5.5m)
  const arcHalfAngle = Math.acos(5.5 / 9.15);

  // Left side
  ctx.strokeRect(marginX, penY, penW, penH);
  ctx.strokeRect(marginX, sixY, sixW, sixH);
  ctx.beginPath();
  ctx.arc(marginX + spotDist, h / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(marginX + spotDist, h / 2, arcRadius, -arcHalfAngle, arcHalfAngle);
  ctx.stroke();

  // Right side
  ctx.strokeRect(marginX + pw - penW, penY, penW, penH);
  ctx.strokeRect(marginX + pw - sixW, sixY, sixW, sixH);
  ctx.beginPath();
  ctx.arc(marginX + pw - spotDist, h / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(marginX + pw - spotDist, h / 2, arcRadius, Math.PI - arcHalfAngle, Math.PI + arcHalfAngle);
  ctx.stroke();

  // 4 Corner arcs (r = 1.0m, slightly emphasized to 1.6m for crisp readability)
  const cornerR = 1.6 * pxPerMeter;
  ctx.beginPath();
  ctx.arc(marginX, marginY, cornerR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(marginX + pw, marginY, cornerR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(marginX + pw, marginY + ph, cornerR, Math.PI, (3 * Math.PI) / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(marginX, marginY + ph, cornerR, (3 * Math.PI) / 2, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/**
 * Procedural fine woven white goal net texture (alpha transparent).
 */
function createGoalNetTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(235, 244, 250, 0.72)';
  ctx.lineWidth = 2.2;
  const step = 16;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing LED tier fascia ribbon texture (warm golden/cream condensed stadium typography on deep charcoal LED grid).
 */
function createLedRibbonTexture(tickerText: string, accentHex = '#f5d280'): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark LED screen base
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, w, h);

  // Subtle top & bottom glowing gold hairline borders
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(0, 6, w, 4);
  ctx.fillRect(0, h - 10, w, 4);
  ctx.globalAlpha = 1;

  // Bold high-contrast stadium text repeated seamlessly
  const cleanText = tickerText.trim().toUpperCase() || 'VELMORA CITY  •  FIRST DIVISION  •  MATCHDAY 24  •  ';
  ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff5d6';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 14;

  const textWidth = ctx.measureText(cleanText + '   ').width;
  let x = 24;
  while (x < w + textWidth) {
    ctx.fillText(cleanText, x, h / 2 + 2);
    x += textWidth;
  }
  ctx.shadowBlur = 0;

  // Subtle LED horizontal scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Low pitch-side perimeter LED ad board texture.
 */
function createPerimeterAdTexture(homeCode: string, awayCode: string, stadiumName: string): THREE.CanvasTexture {
  const w = 2048;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091018';
  ctx.fillRect(0, 0, w, h);

  // Subtle emerald & gold accent bar
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#0f766e');
  grad.addColorStop(0.25, '#10b981');
  grad.addColorStop(0.5, '#d97706');
  grad.addColorStop(0.75, '#10b981');
  grad.addColorStop(1, '#0f766e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 6);
  ctx.fillRect(0, h - 6, w, 6);

  const label = `${stadiumName.toUpperCase()}   •   ${homeCode} VS ${awayCode}   •   SEATVIEW 3D LIVE   •   `;
  ctx.font = '800 42px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6fff5';

  const tw = ctx.measureText(label).width;
  let x = 16;
  while (x < w + tw) {
    ctx.fillText(label, x, h / 2 + 1);
    x += tw;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Illuminated rooftop stadium marquee sign texture (e.g., VELMORA / PARK or GELORA BUNG KARNO).
 */
function createStadiumSignTexture(stadiumName: string, singleLine = false): THREE.CanvasTexture {
  const w = 1024;
  const h = singleLine ? 192 : 340;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  const words = stadiumName.trim().toUpperCase().split(/\s+/);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft outer golden-white neon halo
  ctx.fillStyle = '#fff9e6';
  ctx.shadowColor = '#ffd98a';
  ctx.shadowBlur = 24;

  if (singleLine || words.length <= 1) {
    const text = stadiumName.trim().toUpperCase();
    const fontSize = text.length > 14 ? 86 : 114;
    ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(text, w / 2, h / 2);
  } else {
    // Split into primary bold line + secondary spaced line like "VELMORA" / "PARK"
    const line1 = words.length >= 3 ? words.slice(0, words.length - 1).join(' ') : words[0];
    const line2 = words.length >= 3 ? words[words.length - 1] : words.slice(1).join(' ');

    const f1 = line1.length > 10 ? 112 : 148;
    ctx.font = `900 ${f1}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(line1, w / 2, h * 0.36);

    ctx.font = `800 66px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#f5e8c8';
    const spaced = line2.split('').join(' ');
    ctx.fillText(spaced, w / 2, h * 0.77);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Architectural ribbed roof panel texture so the curved stadium roof shows radial seam lines.
 */
function createRoofPanelTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Gradient from outer darker roof edge (v=1) to slightly brighter inner translucent rim (v=0)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#303b49');
  grad.addColorStop(0.35, '#222b36');
  grad.addColorStop(1, '#151b23');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle metallic panel seams along radial direction
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Concentric purlin grooves
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 3;
  [h * 0.28, h * 0.62, h * 0.88].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Night urban plaza ground texture with subtle concentric promenade paving and baked golden lamp light pools.
 */
function createPlazaGroundTexture(bollardPositions: { x: number; z: number }[]): THREE.CanvasTexture {
  const size = 1024;
  const worldSpan = 340; // covers -170..+170m
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090c11';
  ctx.fillRect(0, 0, size, size);

  const toCanvas = (wx: number, wz: number) => [
    ((wx / worldSpan) + 0.5) * size,
    ((wz / worldSpan) + 0.5) * size,
  ];

  // Subtle concentric architectural plaza rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 2;
  [30, 36.5, 43, 52].forEach((offset) => {
    ctx.beginPath();
    for (let i = 0; i <= 128; i++) {
      const pt = sampleBowlPoint(i / 128, offset);
      const [cx, cy] = toCanvas(pt.x, pt.z);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.closePath();
    ctx.stroke();
  });

  // Radial walkway seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 32; i++) {
    const pInner = sampleBowlPoint(i / 32, 27);
    const pOuter = sampleBowlPoint(i / 32, 56);
    const [x0, y0] = toCanvas(pInner.x, pInner.z);
    const [x1, y1] = toCanvas(pOuter.x, pOuter.z);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Soft golden pools of warm streetlight under each exterior bollard!
  bollardPositions.forEach((b) => {
    const [cx, cy] = toCanvas(b.x, b.z);
    const rad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 24);
    rad.addColorStop(0, 'rgba(255, 206, 115, 0.42)');
    rad.addColorStop(0.4, 'rgba(235, 168, 72, 0.14)');
    rad.addColorStop(1, 'rgba(235, 168, 72, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildStadiumGeometry(options: StadiumSceneBuildOptions): StadiumGeometryHandles {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const D = STADIUM_DIMS;

  // =========================================================================
  // 1. PITCH, RUNOFF TURF, GOALS & CORNER FLAGS
  // =========================================================================

  // Outer green turf runoff snugly filling the inner bowl footprint
  const runoffShape = createRoundedRectShape(
    D.straightHalfX + D.innerCornerRadius + 0.3,
    D.straightHalfZ + D.innerCornerRadius + 0.3,
    D.innerCornerRadius
  );
  const runoffGeo = track(new THREE.ShapeGeometry(runoffShape, 24));
  runoffGeo.rotateX(-Math.PI / 2);
  const runoffMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x183924,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const runoffMesh = new THREE.Mesh(runoffGeo, runoffMat);
  runoffMesh.position.y = -0.02;
  runoffMesh.receiveShadow = true;
  group.add(runoffMesh);

  // Dark perimeter apron border strip right inside the front wall
  const pitchBorderGeo = track(
    createLoopStrip(-1.2, 0.01, 0.1, 0.01, 160, 0.05)
  );
  const darkConcreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161c24,
      roughness: 0.88,
      metalness: 0.12,
    })
  );
  const pitchBorder = new THREE.Mesh(pitchBorderGeo, darkConcreteMat);
  group.add(pitchBorder);

  // Main Football Pitch (105m x 68m)
  const pitchTex = track(createDetailedPitchTexture());
  const pitchGeo = track(new THREE.PlaneGeometry(D.pitchLength, D.pitchWidth));
  const pitchMat = track(
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0.02;
  pitchMesh.receiveShadow = true;
  group.add(pitchMesh);

  // 3D Goals with realistic woven nets (at x = ±52.5m)
  const postMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.25,
      metalness: 0.35,
    })
  );
  const netTex = track(createGoalNetTexture());
  const netMat = track(
    new THREE.MeshStandardMaterial({
      map: netTex,
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      roughness: 0.8,
      depthWrite: false,
    })
  );

  const goalW = 7.32;
  const goalH = 2.44;
  const goalD = 2.15;
  const postRadius = 0.075;
  const postGeo = track(new THREE.CylinderGeometry(postRadius, postRadius, goalH, 10));
  const crossbarGeo = track(new THREE.CylinderGeometry(postRadius, postRadius, goalW + postRadius * 2, 10));
  const stanchionGeo = track(new THREE.CylinderGeometry(0.04, 0.04, goalD, 8));
  const backNetGeo = track(new THREE.PlaneGeometry(goalW, goalH));
  const topNetGeo = track(new THREE.PlaneGeometry(goalD, goalW));
  const sideNetGeo = track(new THREE.PlaneGeometry(goalD, goalH));

  [-1, 1].forEach((side) => {
    const gx = side * (D.pitchLength / 2);
    const goalGroup = new THREE.Group();

    const pLeft = new THREE.Mesh(postGeo, postMat);
    pLeft.position.set(gx, goalH / 2, -goalW / 2);
    const pRight = new THREE.Mesh(postGeo, postMat);
    pRight.position.set(gx, goalH / 2, goalW / 2);

    const crossbar = new THREE.Mesh(crossbarGeo, postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(gx, goalH, 0);

    // Top rear support bars
    [-goalW / 2, goalW / 2].forEach((zOff) => {
      const bar = new THREE.Mesh(stanchionGeo, postMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(gx + side * (goalD / 2), goalH - 0.08, zOff);
      goalGroup.add(bar);
    });

    // Net panels (back, top, left side, right side)
    const backNet = new THREE.Mesh(backNetGeo, netMat);
    backNet.position.set(gx + side * goalD, goalH / 2, 0);
    backNet.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;

    const topNet = new THREE.Mesh(topNetGeo, netMat);
    topNet.position.set(gx + side * (goalD / 2), goalH, 0);
    topNet.rotation.x = Math.PI / 2;

    const leftNet = new THREE.Mesh(sideNetGeo, netMat);
    leftNet.position.set(gx + side * (goalD / 2), goalH / 2, -goalW / 2);

    const rightNet = new THREE.Mesh(sideNetGeo, netMat);
    rightNet.position.set(gx + side * (goalD / 2), goalH / 2, goalW / 2);

    goalGroup.add(pLeft, pRight, crossbar, backNet, topNet, leftNet, rightNet);
    group.add(goalGroup);
  });

  // 4 Corner Flags at exact pitch corners (±52.5, ±34.0)
  const flagPoleGeo = track(new THREE.CylinderGeometry(0.032, 0.038, 1.65, 8));
  const flagClothGeo = track(new THREE.PlaneGeometry(0.55, 0.36, 4, 1));
  flagClothGeo.translate(0.275, 0, 0);
  const flagClothMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.6,
    })
  );

  const cornerFlagMeshes: THREE.Mesh[] = [];
  const halfPX = D.pitchLength / 2;
  const halfPZ = D.pitchWidth / 2;
  [
    [-halfPX, -halfPZ, 0.4],
    [halfPX, -halfPZ, 2.5],
    [halfPX, halfPZ, -2.5],
    [-halfPX, halfPZ, -0.4],
  ].forEach(([cx, cz, rotY]) => {
    const pole = new THREE.Mesh(flagPoleGeo, postMat);
    pole.position.set(cx, 0.84, cz);
    const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
    cloth.position.set(cx, 1.46, cz);
    cloth.rotation.y = rotY;
    group.add(pole, cloth);
    cornerFlagMeshes.push(cloth);
  });

  // =========================================================================
  // 2. PITCH PERIMETER LED BOARDS
  // =========================================================================
  const perimeterAdTexture = track(
    createPerimeterAdTexture(options.homeCode, options.awayCode, options.stadiumName)
  );
  const perimeterAdMat = track(
    new THREE.MeshBasicMaterial({
      map: perimeterAdTexture,
      color: new THREE.Color(1.05, 1.05, 1.05),
    })
  );
  const perimAdBackMat = track(new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.85 }));

  const adHalfX = halfPX + 4.4;
  const adHalfZ = halfPZ + 3.6;
  const adH = 0.92;
  const adLongGeo = track(new THREE.BoxGeometry(adHalfX * 2, adH, 0.22));
  const adShortGeo = track(new THREE.BoxGeometry(0.22, adH, adHalfZ * 2));

  // Long sides (faces pitch inward)
  [-adHalfZ, adHalfZ].forEach((zPos) => {
    const m = new THREE.Mesh(adLongGeo, [
      perimAdBackMat,
      perimAdBackMat,
      perimAdBackMat,
      perimAdBackMat,
      zPos < 0 ? perimeterAdMat : perimAdBackMat,
      zPos > 0 ? perimeterAdMat : perimAdBackMat,
    ]);
    m.position.set(0, adH / 2 + 0.02, zPos);
    group.add(m);
  });
  // Short ends behind goals
  [-adHalfX, adHalfX].forEach((xPos) => {
    const m = new THREE.Mesh(adShortGeo, [
      xPos < 0 ? perimeterAdMat : perimAdBackMat,
      xPos > 0 ? perimeterAdMat : perimAdBackMat,
      perimAdBackMat,
      perimAdBackMat,
      perimAdBackMat,
      perimAdBackMat,
    ]);
    m.position.set(xPos, adH / 2 + 0.02, 0);
    group.add(m);
  });

  // =========================================================================
  // 3. CONTINUOUS 360° OVAL TWO-TIER STADIUM BOWL
  // =========================================================================
  const bowlConcreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b232c,
      roughness: 0.86,
      metalness: 0.14,
    })
  );
  const tierDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26373e, // subtle muted teal-slate architectural base matching Velmora Park
      roughness: 0.78,
      metalness: 0.08,
    })
  );
  const safetyGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x94d2d9,
      transparent: true,
      opacity: 0.22,
      roughness: 0.15,
      metalness: 0.1,
      side: THREE.DoubleSide,
    })
  );

  const concreteParts: THREE.BufferGeometry[] = [];
  const deckParts: THREE.BufferGeometry[] = [];
  const BOWL_SEGS = 192;

  // Front concrete perimeter wall (d = 0 -> d = 0.7, y = 0 -> frontWallHeight)
  concreteParts.push(createLoopStrip(0, 0, 0, D.frontWallHeight, BOWL_SEGS, 0.05));
  concreteParts.push(createLoopStrip(0, D.frontWallHeight, D.lowerTier.startOffset, D.frontWallHeight, BOWL_SEGS, 0.05));

  // Front translucent safety glass guardrail around lower bowl edge
  const frontGlassGeo = track(
    createLoopStrip(0.15, D.frontWallHeight, 0.15, D.frontWallHeight + D.frontRailHeight, BOWL_SEGS, 0.05)
  );
  group.add(new THREE.Mesh(frontGlassGeo, safetyGlassMat));

  // Helper to build all stepped concrete risers + seating treads for a tier
  const appendTierSteps = (tier: typeof D.lowerTier) => {
    for (let r = 0; r < tier.rows; r++) {
      const dFront = tier.startOffset + r * tier.stepDepth;
      const dBack = dFront + tier.stepDepth;
      const yBottom = tier.startY + r * tier.stepHeight;
      const yTop = yBottom + tier.stepHeight;

      // Vertical riser face (inward toward pitch)
      concreteParts.push(createLoopStrip(dFront, yBottom, dFront, yTop, BOWL_SEGS, 0.05));
      // Horizontal seating tread deck (upward)
      deckParts.push(createLoopStrip(dFront, yTop, dBack, yTop, BOWL_SEGS, 0.05));
    }
  };

  // Lower Bowl (14 stepped rows)
  appendTierSteps(D.lowerTier);
  const lowerEndD = D.lowerTier.startOffset + D.lowerTier.rows * D.lowerTier.stepDepth;
  const lowerEndY = D.lowerTier.startY + D.lowerTier.rows * D.lowerTier.stepHeight;

  // Lower back walkway + rear concourse wall underneath Upper Tier
  concreteParts.push(createLoopStrip(lowerEndD, lowerEndY, lowerEndD + 2.8, lowerEndY, BOWL_SEGS, 0.05));
  concreteParts.push(createLoopStrip(lowerEndD + 2.8, lowerEndY, lowerEndD + 2.8, D.fasciaBottomY, BOWL_SEGS, 0.05));

  // Mid-Tier Cantilevered Fascia (separating Lower Bowl & Upper Club Tier)
  // Underside soffit closing lower concourse ceiling
  concreteParts.push(createLoopStrip(lowerEndD + 2.8, D.fasciaBottomY, D.fasciaOffset, D.fasciaBottomY, BOWL_SEGS, 0.05));
  // Fascia inner vertical concrete face
  concreteParts.push(createLoopStrip(D.fasciaOffset, D.fasciaBottomY, D.fasciaOffset, D.fasciaTopY, BOWL_SEGS, 0.05));
  // Fascia top walkway connecting into Upper Tier row 0
  concreteParts.push(createLoopStrip(D.fasciaOffset, D.fasciaTopY, D.upperTier.startOffset, D.fasciaTopY, BOWL_SEGS, 0.05));

  // Upper Club Tier glass safety lip along fascia top
  const upperGlassGeo = track(
    createLoopStrip(D.fasciaOffset + 0.14, D.fasciaTopY, D.fasciaOffset + 0.14, D.fasciaTopY + 0.72, BOWL_SEGS, 0.05)
  );
  group.add(new THREE.Mesh(upperGlassGeo, safetyGlassMat));

  // Upper Club Tier (10 steeper stepped rows)
  appendTierSteps(D.upperTier);
  const upperEndD = D.upperTier.startOffset + D.upperTier.rows * D.upperTier.stepDepth;
  const upperEndY = D.upperTier.startY + D.upperTier.rows * D.upperTier.stepHeight;

  // Upper rear concourse walkway + inner back wall up to roof height
  concreteParts.push(createLoopStrip(upperEndD, upperEndY, D.outerWallOffset - 0.5, upperEndY, BOWL_SEGS, 0.05));
  concreteParts.push(
    createLoopStrip(D.outerWallOffset - 0.5, upperEndY, D.outerWallOffset - 0.5, D.outerWallHeight, BOWL_SEGS, 0.05)
  );

  // Exterior structural wall shell (facing outward)
  concreteParts.push(createLoopStrip(D.outerWallOffset, D.outerWallHeight, D.outerWallOffset, 0, BOWL_SEGS, 0.05));
  // Top rim cap closing inner wall to outer wall
  concreteParts.push(
    createLoopStrip(D.outerWallOffset - 0.5, D.outerWallHeight, D.outerWallOffset, D.outerWallHeight, BOWL_SEGS, 0.05)
  );

  const mergedConcreteGeo = track(mergeGeometries(concreteParts, false));
  concreteParts.forEach((g) => g.dispose());
  const bowlConcreteMesh = new THREE.Mesh(mergedConcreteGeo, bowlConcreteMat);
  bowlConcreteMesh.receiveShadow = true;
  group.add(bowlConcreteMesh);

  const mergedDeckGeo = track(mergeGeometries(deckParts, false));
  deckParts.forEach((g) => g.dispose());
  const bowlDeckMesh = new THREE.Mesh(mergedDeckGeo, tierDeckMat);
  bowlDeckMesh.receiveShadow = true;
  group.add(bowlDeckMesh);

  // =========================================================================
  // 4. RADIAL CONCRETE STAIR AISLES & WARM VOMITORY ACCENTS (16 BAYS)
  // =========================================================================
  const aisleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x33414c,
      roughness: 0.8,
      metalness: 0.1,
    })
  );
  const stairStepGeo = track(new THREE.BoxGeometry(1.15, 0.12, 0.92));
  const totalStairSteps = BOWL_BAYS.length * (D.lowerTier.rows + D.upperTier.rows);
  const stairInstanced = new THREE.InstancedMesh(stairStepGeo, aisleMat, totalStairSteps);
  const dummy = new THREE.Object3D();
  let sIdx = 0;

  for (const bay of BOWL_BAYS) {
    const tAisle = bay.tStart;
    // Lower tier steps
    for (let r = 0; r < D.lowerTier.rows; r++) {
      const d = D.lowerTier.startOffset + (r + 0.5) * D.lowerTier.stepDepth;
      const y = D.lowerTier.startY + (r + 1) * D.lowerTier.stepHeight + 0.02;
      const pt = sampleBowlPoint(tAisle, d);
      dummy.position.set(pt.x, y, pt.z);
      dummy.lookAt(pt.x - pt.nx, y, pt.z - pt.nz);
      dummy.updateMatrix();
      stairInstanced.setMatrixAt(sIdx++, dummy.matrix);
    }
    // Upper tier steps
    for (let r = 0; r < D.upperTier.rows; r++) {
      const d = D.upperTier.startOffset + (r + 0.5) * D.upperTier.stepDepth;
      const y = D.upperTier.startY + (r + 1) * D.upperTier.stepHeight + 0.02;
      const pt = sampleBowlPoint(tAisle, d);
      dummy.position.set(pt.x, y, pt.z);
      dummy.lookAt(pt.x - pt.nx, y, pt.z - pt.nz);
      dummy.updateMatrix();
      stairInstanced.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  stairInstanced.instanceMatrix.needsUpdate = true;
  group.add(stairInstanced);

  // Subtle recessed dark vomitory entry portals at top of lower tier + mid upper tier
  const vomitoryGeo = track(new THREE.BoxGeometry(2.6, 2.2, 0.65));
  const vomitoryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b1017,
      emissive: 0x261d12,
      emissiveIntensity: 0.75,
      roughness: 0.9,
    })
  );
  const vomitoryMesh = new THREE.InstancedMesh(vomitoryGeo, vomitoryMat, BOWL_BAYS.length);
  BOWL_BAYS.forEach((bay, i) => {
    const pt = sampleBowlPoint(bay.tCenter, lowerEndD + 2.45);
    dummy.position.set(pt.x, lowerEndY + 1.1, pt.z);
    dummy.lookAt(pt.x - pt.nx, lowerEndY + 1.1, pt.z - pt.nz);
    dummy.updateMatrix();
    vomitoryMesh.setMatrixAt(i, dummy.matrix);
  });
  vomitoryMesh.instanceMatrix.needsUpdate = true;
  group.add(vomitoryMesh);

  // =========================================================================
  // 5. CONTINUOUS GLOWING LED RIBBON BOARD ON MID-TIER FASCIA
  // =========================================================================
  const ledRibbonTexture = track(createLedRibbonTexture(options.ribbonText));
  const ribbonPerimeter = getBowlPerimeterLength(D.fasciaOffset);
  // ~14 repetitions around the 380m perimeter keeps text crisp & readable
  const ledRibbonGeo = track(
    createLoopStrip(
      D.fasciaOffset - 0.08,
      D.ledRibbonBottomY,
      D.fasciaOffset - 0.08,
      D.ledRibbonTopY,
      BOWL_SEGS,
      14 / ribbonPerimeter
    )
  );
  const ledRibbonMat = track(
    new THREE.MeshBasicMaterial({
      map: ledRibbonTexture,
      // Mild HDR lift (>1.0) so UnrealBloomPass creates a soft luxurious halo around the letters
      color: new THREE.Color(1.38, 1.32, 1.18),
    })
  );
  const ledRibbonMesh = new THREE.Mesh(ledRibbonGeo, ledRibbonMat);
  group.add(ledRibbonMesh);

  // =========================================================================
  // 6. EXTERIOR ARCHITECTURAL LOUVER FINS + WARM CONCOURSE GLOW BAND
  // =========================================================================
  const finCount = 96;
  const finGeo = track(new THREE.BoxGeometry(0.42, D.outerWallHeight + 0.4, 1.45));
  const finMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x202733,
      roughness: 0.48,
      metalness: 0.45,
    })
  );
  const finInstanced = new THREE.InstancedMesh(finGeo, finMat, finCount);
  for (let i = 0; i < finCount; i++) {
    const pt = sampleBowlPoint(i / finCount, D.outerWallOffset + 0.55);
    dummy.position.set(pt.x, D.outerWallHeight * 0.5, pt.z);
    dummy.lookAt(pt.x + pt.nx, D.outerWallHeight * 0.5, pt.z + pt.nz);
    dummy.updateMatrix();
    finInstanced.setMatrixAt(i, dummy.matrix);
  }
  finInstanced.instanceMatrix.needsUpdate = true;
  group.add(finInstanced);

  // Horizontal warm architectural glow band peeking behind the exterior facade fins
  const facadeGlowGeo = track(
    createLoopStrip(D.outerWallOffset + 0.06, 10.6, D.outerWallOffset + 0.06, 9.6, BOWL_SEGS, 0.05)
  );
  const facadeGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.25, 0.96, 0.58),
      transparent: true,
      opacity: 0.65,
    })
  );
  group.add(new THREE.Mesh(facadeGlowGeo, facadeGlowMat));

  // Upper facade cornice ring
  const corniceParts: THREE.BufferGeometry[] = [
    createLoopStrip(D.outerWallOffset + 0.1, D.outerWallHeight + 0.3, D.roofOuterOffset, D.roofOuterY, BOWL_SEGS, 0.05),
    createLoopStrip(D.roofOuterOffset, D.roofOuterY, D.roofOuterOffset, D.roofOuterY - 0.95, BOWL_SEGS, 0.05),
  ];
  const corniceGeo = track(mergeGeometries(corniceParts, false));
  corniceParts.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(corniceGeo, finMat));

  // =========================================================================
  // 7. CURVED CANTILEVERED ROOF CANOPY, RADIAL TRUSSES & FLOODLIGHT RING
  // =========================================================================
  const roofTex = track(createRoofPanelTexture());
  // Outer structural roof rim (opaque dark metallic framing the stadium crown)
  const roofOuterMat = track(
    new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.48,
      metalness: 0.46,
    })
  );
  // Inner cantilevered architectural skylight glass canopy so Upper Club Tier seats shine cleanly through from Overview
  const roofSkylightMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a3644,
      roughness: 0.22,
      metalness: 0.18,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const roofUnderMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x202833,
      roughness: 0.68,
      metalness: 0.3,
    })
  );

  // Smooth curved roof surface across 8 radial rings: inner 5 rings translucent skylight, outer 3 rings solid metallic rim
  const roofRadialSteps = 8;
  const roofSolidTopStrips: THREE.BufferGeometry[] = [];
  const roofSolidUnderStrips: THREE.BufferGeometry[] = [];
  const roofSkylightStrips: THREE.BufferGeometry[] = [];
  for (let i = 0; i < roofRadialSteps; i++) {
    const u0 = i / roofRadialSteps;
    const u1 = (i + 1) / roofRadialSteps;
    const d0 = D.roofInnerOffset + u0 * (D.roofOuterOffset - D.roofInnerOffset);
    const d1 = D.roofInnerOffset + u1 * (D.roofOuterOffset - D.roofInnerOffset);
    const y0 = sampleRoofHeight(d0);
    const y1 = sampleRoofHeight(d1);

    const topStrip = createLoopStrip(d0, y0, d1, y1, BOWL_SEGS, 0.06);
    const uvAttr = topStrip.getAttribute('uv');
    for (let k = 0; k < uvAttr.count; k++) {
      uvAttr.setY(k, k % 2 === 0 ? u0 : u1);
    }

    if (i < 5) {
      roofSkylightStrips.push(topStrip);
    } else {
      roofSolidTopStrips.push(topStrip);
      roofSolidUnderStrips.push(createLoopStrip(d1, y1 - 0.42, d0, y0 - 0.42, BOWL_SEGS, 0.05));
    }
  }
  const mergedRoofSkylight = track(mergeGeometries(roofSkylightStrips, false));
  roofSkylightStrips.forEach((g) => g.dispose());
  const skylightMesh = new THREE.Mesh(mergedRoofSkylight, roofSkylightMat);
  skylightMesh.renderOrder = 2;
  group.add(skylightMesh);

  const mergedRoofTop = track(mergeGeometries(roofSolidTopStrips, false));
  roofSolidTopStrips.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(mergedRoofTop, roofOuterMat));

  const mergedRoofUnder = track(mergeGeometries(roofSolidUnderStrips, false));
  roofSolidUnderStrips.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(mergedRoofUnder, roofUnderMat));

  // Inner roof compression ring fascia
  const innerRimParts: THREE.BufferGeometry[] = [
    createLoopStrip(D.roofInnerOffset, D.roofInnerY - 0.65, D.roofInnerOffset, D.roofInnerY + 0.15, BOWL_SEGS, 0.05),
    createLoopStrip(D.roofInnerOffset, D.roofInnerY + 0.15, D.roofInnerOffset + 0.65, D.roofInnerY + 0.15, BOWL_SEGS, 0.05),
  ];
  const innerRimGeo = track(mergeGeometries(innerRimParts, false));
  innerRimParts.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(innerRimGeo, finMat));

  // 64 Radial Curved Roof Trusses / Ribs (built from crisp beam segments)
  const trussCount = 64;
  const trussSegmentsPerRib = 4;
  const trussBeamGeo = track(new THREE.BoxGeometry(0.28, 0.58, 1.0));
  const trussMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x323d4d,
      roughness: 0.42,
      metalness: 0.65,
    })
  );
  const trussInstanced = new THREE.InstancedMesh(trussBeamGeo, trussMat, trussCount * trussSegmentsPerRib);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const mid = new THREE.Vector3();
  let tIdx = 0;

  for (let i = 0; i < trussCount; i++) {
    const t = i / trussCount;
    for (let s = 0; s < trussSegmentsPerRib; s++) {
      const f0 = s / trussSegmentsPerRib;
      const f1 = (s + 1) / trussSegmentsPerRib;
      const d0 = D.roofInnerOffset + f0 * (D.roofOuterOffset - D.roofInnerOffset);
      const d1 = D.roofInnerOffset + f1 * (D.roofOuterOffset - D.roofInnerOffset);
      const b0 = sampleBowlPoint(t, d0);
      const b1 = sampleBowlPoint(t, d1);
      pA.set(b0.x, sampleRoofHeight(d0) - 0.32, b0.z);
      pB.set(b1.x, sampleRoofHeight(d1) - 0.32, b1.z);

      mid.addVectors(pA, pB).multiplyScalar(0.5);
      const segLen = pA.distanceTo(pB);
      dummy.position.copy(mid);
      dummy.lookAt(pB);
      dummy.scale.set(1, 1, segLen + 0.12);
      dummy.updateMatrix();
      trussInstanced.setMatrixAt(tIdx++, dummy.matrix);
    }
  }
  dummy.scale.set(1, 1, 1);
  trussInstanced.instanceMatrix.needsUpdate = true;
  group.add(trussInstanced);

  // Continuous Glowing Interior Floodlight Ring + 48 Angled Stadium Floodlight Banks
  const floodlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(1.0, 0.95, 0.84),
      emissiveIntensity: 2.35, // Triggers refined UnrealBloom halo
      roughness: 0.2,
    })
  );
  // Placed slightly inward (-0.06m) of innerRim so it is never occluded, plus a downward-facing soffit glow strip
  const floodRingParts: THREE.BufferGeometry[] = [
    createLoopStrip(
      D.roofInnerOffset - 0.06,
      D.roofInnerY - 0.62,
      D.roofInnerOffset - 0.06,
      D.roofInnerY - 0.22,
      BOWL_SEGS,
      0.05
    ),
    createLoopStrip(
      D.roofInnerOffset + 0.55,
      D.roofInnerY - 0.64,
      D.roofInnerOffset - 0.06,
      D.roofInnerY - 0.64,
      BOWL_SEGS,
      0.05
    ),
  ];
  const floodRingGeo = track(mergeGeometries(floodRingParts, false));
  floodRingParts.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(floodRingGeo, floodlightMat));

  const floodBankCount = 48;
  const floodBankGeo = track(new THREE.BoxGeometry(2.3, 0.54, 0.28));
  const floodBanks = new THREE.InstancedMesh(floodBankGeo, floodlightMat, floodBankCount);
  for (let i = 0; i < floodBankCount; i++) {
    const pt = sampleBowlPoint((i + 0.5) / floodBankCount, D.roofInnerOffset + 0.15);
    const fy = D.roofInnerY - 0.78;
    dummy.position.set(pt.x, fy, pt.z);
    // Aim each floodlight bank down toward pitch center
    dummy.lookAt(pt.x * 0.22, 0, pt.z * 0.22);
    dummy.updateMatrix();
    floodBanks.setMatrixAt(i, dummy.matrix);
  }
  floodBanks.instanceMatrix.needsUpdate = true;
  group.add(floodBanks);

  // =========================================================================
  // 8. ILLUMINATED ROOFTOP STADIUM NAME SIGN + INNER MARQUEE SIGN
  // =========================================================================
  const rooftopSignTex = track(createStadiumSignTexture(options.stadiumName, false));
  const rooftopSignMat = track(
    new THREE.MeshBasicMaterial({
      map: rooftopSignTex,
      transparent: true,
      color: new THREE.Color(1.45, 1.4, 1.28),
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Mounted cleanly above the North curved roof crown (-Z) with zero roof clipping
  const signOffsetD = 13.5;
  const signZ = -(D.straightHalfZ + D.innerCornerRadius + signOffsetD);
  const signY = sampleRoofHeight(signOffsetD) + 2.05;

  // Sleek steel support beams anchoring the rooftop marquee to the roof trusses
  const signGantryGeo = track(new THREE.BoxGeometry(52, 0.36, 0.85));
  const signGantry = new THREE.Mesh(signGantryGeo, finMat);
  signGantry.position.set(0, signY - 1.15, signZ);
  group.add(signGantry);

  // Outer glowing marquee lettering (tilted 16° toward aerial Overview camera)
  const rooftopSignGeo = track(new THREE.PlaneGeometry(52, 14.5));
  const rooftopSign = new THREE.Mesh(rooftopSignGeo, rooftopSignMat);
  rooftopSign.position.set(0, signY, signZ);
  rooftopSign.rotation.x = -Math.PI / 2 + 0.28;
  group.add(rooftopSign);

  // Inner bowl glowing roof sign tucked cleanly beneath the North inner roof rim (y=19.8..24.4)
  const innerSignTex = track(createStadiumSignTexture(options.stadiumName, true));
  const innerSignMat = track(
    new THREE.MeshBasicMaterial({
      map: innerSignTex,
      transparent: true,
      color: new THREE.Color(1.35, 1.3, 1.18),
      depthWrite: false,
    })
  );
  const innerSignZ = -(D.straightHalfZ + D.innerCornerRadius + D.roofInnerOffset + 0.15);
  const innerSignGeo = track(new THREE.PlaneGeometry(42, 4.6));
  const innerSign = new THREE.Mesh(innerSignGeo, innerSignMat);
  innerSign.position.set(0, D.roofInnerY - 2.95, innerSignZ + 0.25);
  group.add(innerSign);

  // =========================================================================
  // 9. MOODY NIGHT EXTERIOR PLAZA, GOLDEN BOLLARD LAMPS & PARK TREES
  // =========================================================================
  const bollardCount = 44;
  const bollardPositions: { x: number; z: number }[] = [];
  for (let i = 0; i < bollardCount; i++) {
    const pt = sampleBowlPoint(i / bollardCount, D.bollardRingOffset);
    bollardPositions.push({ x: pt.x, z: pt.z });
  }

  // Wide night urban ground plane with baked golden bollard light pools
  const plazaTex = track(createPlazaGroundTexture(bollardPositions));
  const groundGeo = track(new THREE.PlaneGeometry(340, 340));
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTex,
      roughness: 0.94,
      metalness: 0.04,
    })
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.06;
  group.add(groundMesh);

  // Outer infinite dark horizon floor blending seamlessly into night fog
  const farFloorGeo = track(new THREE.PlaneGeometry(900, 900));
  const farFloorMat = track(new THREE.MeshBasicMaterial({ color: 0x070a0f }));
  const farFloor = new THREE.Mesh(farFloorGeo, farFloorMat);
  farFloor.rotation.x = -Math.PI / 2;
  farFloor.position.y = -0.14;
  group.add(farFloor);

  // Solid low architectural promenade curb ring encircling the plaza
  const curbParts: THREE.BufferGeometry[] = [
    createLoopStrip(D.promenadeOuterOffset - 0.75, -0.05, D.promenadeOuterOffset - 0.75, 0.16, 160, 0.05),
    createLoopStrip(D.promenadeOuterOffset - 0.75, 0.16, D.promenadeOuterOffset, 0.16, 160, 0.05),
    createLoopStrip(D.promenadeOuterOffset, 0.16, D.promenadeOuterOffset, -0.05, 160, 0.05),
  ];
  const curbGeo = track(mergeGeometries(curbParts, false));
  curbParts.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(curbGeo, darkConcreteMat));

  // Perimeter Golden Bollard Lamps (poles + glowing warm HDR bulbs)
  const bollardPoleGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 8));
  const bollardPoleMat = track(new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.6, metalness: 0.5 }));
  const bollardBulbGeo = track(new THREE.SphereGeometry(0.28, 10, 10));
  const bollardBulbMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.85, 1.38, 0.68), // Warm golden glow picked up softly by UnrealBloom
    })
  );

  const bollardPoles = new THREE.InstancedMesh(bollardPoleGeo, bollardPoleMat, bollardCount);
  const bollardBulbs = new THREE.InstancedMesh(bollardBulbGeo, bollardBulbMat, bollardCount);
  bollardPositions.forEach((bp, i) => {
    dummy.position.set(bp.x, 1.4, bp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bp.x, 2.9, bp.z);
    dummy.updateMatrix();
    bollardBulbs.setMatrixAt(i, dummy.matrix);
  });
  bollardPoles.instanceMatrix.needsUpdate = true;
  bollardBulbs.instanceMatrix.needsUpdate = true;
  group.add(bollardPoles, bollardBulbs);

  // Stylized dark night park trees encircling the outer plaza (gives depth & architectural scale)
  const treeCount = 110;
  const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6));
  const canopyGeo = track(new THREE.IcosahedronGeometry(2.15, 1));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.95 }));
  const canopyMat = track(new THREE.MeshStandardMaterial({ color: 0x131d1a, roughness: 0.92 }));

  const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const treeCanopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

  let treeSeed = 4242;
  const nextRand = () => {
    treeSeed = (treeSeed * 16807) % 2147483647;
    return (treeSeed - 1) / 2147483646;
  };
  for (let i = 0; i < treeCount; i++) {
    const t = (i + nextRand() * 0.7) / treeCount;
    const radial = 48 + nextRand() * 36;
    const pt = sampleBowlPoint(t, radial);
    const scale = 0.75 + nextRand() * 0.75;

    dummy.position.set(pt.x, 1.2 * scale, pt.z);
    dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    treeTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pt.x, 3.3 * scale, pt.z);
    dummy.scale.set(scale * 1.05, scale * 1.25, scale * 1.05);
    dummy.updateMatrix();
    treeCanopies.setMatrixAt(i, dummy.matrix);
  }
  treeTrunks.instanceMatrix.needsUpdate = true;
  treeCanopies.instanceMatrix.needsUpdate = true;
  group.add(treeTrunks, treeCanopies);

  return {
    group,
    ledRibbonTexture,
    perimeterAdTexture,
    floodlightMat,
    rooftopSignMat,
    innerSignMat,
    bollardBulbMat,
    facadeGlowMat,
    cornerFlagMeshes,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
