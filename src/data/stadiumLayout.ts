export interface BowlPoint {
  x: number;
  z: number;
  /** Unit outward normal (pointing away from pitch) */
  nx: number;
  nz: number;
  /** Unit clockwise tangent */
  tx: number;
  tz: number;
  /** Local arc-length per unit of parameter t at radial offset d */
  segment: 'north-side' | 'ne-corner' | 'east-end' | 'se-corner' | 'south-side' | 'sw-corner' | 'west-end' | 'nw-corner';
}

export interface TierConfig {
  id: 'lower' | 'upper';
  label: string;
  startOffset: number;
  rows: number;
  stepDepth: number;
  stepHeight: number;
  startY: number;
}

export const STADIUM_DIMS = {
  // FIFA regulation pitch (meters)
  pitchLength: 105,
  pitchWidth: 68,
  runoffLength: 118,
  runoffWidth: 80,

  // Inner front bowl wall (rounded rectangle)
  // Straight half-lengths and inner corner fillet radius
  straightHalfX: 48.0, // total straight sideline = 96m
  straightHalfZ: 27.5, // total straight goal end = 55m
  innerCornerRadius: 14.0, // inner opening = 124m x 83m

  // Front barrier & concourse
  frontWallHeight: 1.55,
  frontRailHeight: 0.65,

  // Lower Bowl (100-Level)
  lowerTier: {
    id: 'lower',
    label: 'LOWER BOWL',
    startOffset: 0.7,
    rows: 14,
    stepDepth: 0.94,
    stepHeight: 0.52,
    startY: 1.55,
  } as TierConfig,

  // Mid-tier fascia & glowing LED ribbon
  fasciaOffset: 13.0,
  fasciaBottomY: 10.1,
  fasciaTopY: 12.15,
  ledRibbonBottomY: 10.45,
  ledRibbonTopY: 11.82,

  // Upper Club Tier (200-Level)
  upperTier: {
    id: 'upper',
    label: 'CLUB LEVEL',
    startOffset: 13.7,
    rows: 10,
    stepDepth: 0.92,
    stepHeight: 0.64,
    startY: 12.15,
  } as TierConfig,

  // Rear concourse & exterior architectural facade
  outerWallOffset: 26.2,
  outerWallHeight: 23.6,

  // Curved cantilevered roof canopy
  roofOuterOffset: 28.0,
  roofOuterY: 23.8,
  roofPeakOffset: 16.5,
  roofPeakY: 27.2,
  roofInnerOffset: 4.8,
  roofInnerY: 25.0,

  // Exterior night promenade & plaza
  promenadeOuterOffset: 43.0,
  bollardRingOffset: 36.5,
} as const;

interface PerimeterSegmentDef {
  name: BowlPoint['segment'];
  type: 'line' | 'arc';
  weight: number;
  // For line: start -> end on base inner curve (d = 0)
  x0?: number;
  z0?: number;
  x1?: number;
  z1?: number;
  nx?: number;
  nz?: number;
  // For arc: center (cx, cz) and startAngle -> endAngle
  cx?: number;
  cz?: number;
  a0?: number;
  a1?: number;
}

const SX = STADIUM_DIMS.straightHalfX;
const SZ = STADIUM_DIMS.straightHalfZ;
const R0 = STADIUM_DIMS.innerCornerRadius;
// Reference radius in middle of seating bowl so parameter t has balanced density around straights & corners
const R_REF = R0 + 12.0;

const RAW_SEGMENTS: Omit<PerimeterSegmentDef, 'weight'>[] = [
  // 1. Far long side (-Z, where glowing rooftop stadium sign faces the camera)
  { name: 'north-side', type: 'line', x0: -SX, z0: -(SZ + R0), x1: SX, z1: -(SZ + R0), nx: 0, nz: -1 },
  // 2. Top-right corner
  { name: 'ne-corner', type: 'arc', cx: SX, cz: -SZ, a0: -Math.PI / 2, a1: 0 },
  // 3. Right short end (+X)
  { name: 'east-end', type: 'line', x0: SX + R0, z0: -SZ, x1: SX + R0, z1: SZ, nx: 1, nz: 0 },
  // 4. Bottom-right corner
  { name: 'se-corner', type: 'arc', cx: SX, cz: SZ, a0: 0, a1: Math.PI / 2 },
  // 5. Near long side (+Z)
  { name: 'south-side', type: 'line', x0: SX, z0: SZ + R0, x1: -SX, z1: SZ + R0, nx: 0, nz: 1 },
  // 6. Bottom-left corner
  { name: 'sw-corner', type: 'arc', cx: -SX, cz: SZ, a0: Math.PI / 2, a1: Math.PI },
  // 7. Left short end (-X)
  { name: 'west-end', type: 'line', x0: -(SX + R0), z0: SZ, x1: -(SX + R0), z1: -SZ, nx: -1, nz: 0 },
  // 8. Top-left corner
  { name: 'nw-corner', type: 'arc', cx: -SX, cz: -SZ, a0: Math.PI, a1: (3 * Math.PI) / 2 },
];

const SEGMENT_LENGTHS = RAW_SEGMENTS.map((s) => {
  if (s.type === 'line') {
    return Math.hypot((s.x1 ?? 0) - (s.x0 ?? 0), (s.z1 ?? 0) - (s.z0 ?? 0));
  }
  return (Math.PI / 2) * R_REF;
});

const TOTAL_REF_PERIMETER = SEGMENT_LENGTHS.reduce((sum, l) => sum + l, 0);

const SEGMENTS: (PerimeterSegmentDef & { tStart: number; tEnd: number })[] = [];
let acc = 0;
RAW_SEGMENTS.forEach((seg, idx) => {
  const weight = SEGMENT_LENGTHS[idx] / TOTAL_REF_PERIMETER;
  SEGMENTS.push({
    ...seg,
    weight,
    tStart: acc,
    tEnd: acc + weight,
  });
  acc += weight;
});

/**
 * Sample a point on the rounded-rectangle stadium curve at canonical parameter t in [0, 1)
 * and radial outward offset d >= 0.
 * Keeping t canonical guarantees radial normals never twist across tiers or roof trusses.
 */
export function sampleBowlPoint(tRaw: number, radialOffset: number): BowlPoint {
  const t = ((tRaw % 1) + 1) % 1;
  let seg = SEGMENTS[SEGMENTS.length - 1];
  for (let i = 0; i < SEGMENTS.length; i++) {
    if (t <= SEGMENTS[i].tEnd || i === SEGMENTS.length - 1) {
      seg = SEGMENTS[i];
      break;
    }
  }

  const local = Math.max(0, Math.min(1, (t - seg.tStart) / Math.max(1e-6, seg.weight)));

  if (seg.type === 'line') {
    const nx = seg.nx ?? 0;
    const nz = seg.nz ?? 0;
    const bx = (seg.x0 ?? 0) + ((seg.x1 ?? 0) - (seg.x0 ?? 0)) * local;
    const bz = (seg.z0 ?? 0) + ((seg.z1 ?? 0) - (seg.z0 ?? 0)) * local;
    const dx = (seg.x1 ?? 0) - (seg.x0 ?? 0);
    const dz = (seg.z1 ?? 0) - (seg.z0 ?? 0);
    const len = Math.hypot(dx, dz) || 1;
    return {
      x: bx + nx * radialOffset,
      z: bz + nz * radialOffset,
      nx,
      nz,
      tx: dx / len,
      tz: dz / len,
      segment: seg.name,
    };
  }

  const angle = (seg.a0 ?? 0) + ((seg.a1 ?? 0) - (seg.a0 ?? 0)) * local;
  const nx = Math.cos(angle);
  const nz = Math.sin(angle);
  const r = R0 + radialOffset;
  return {
    x: (seg.cx ?? 0) + nx * r,
    z: (seg.cz ?? 0) + nz * r,
    nx,
    nz,
    tx: -Math.sin(angle),
    tz: Math.cos(angle),
    segment: seg.name,
  };
}

/**
 * Exact perimeter length of the rounded rectangle at radialOffset d.
 */
export function getBowlPerimeterLength(radialOffset: number): number {
  const straightTotal = 4 * SX + 4 * SZ;
  const cornerTotal = 2 * Math.PI * (R0 + radialOffset);
  return straightTotal + cornerTotal;
}

/**
 * Define the 16 radial bays around the bowl so aisles, stairways, and Phase 2 sectors align seamlessly.
 * 4 bays on North/Far straight, 1 NE corner, 2 East end, 1 SE corner,
 * 4 bays on South/Near straight, 1 SW corner, 2 West end, 1 NW corner.
 */
export interface BowlBayDef {
  bayIndex: number;
  tStart: number;
  tEnd: number;
  tCenter: number;
  standArea: string;
  segment: BowlPoint['segment'];
}

export const BOWL_BAYS: BowlBayDef[] = (() => {
  const bays: BowlBayDef[] = [];
  const subCounts: Record<BowlPoint['segment'], { count: number; areaNames: string[] }> = {
    'north-side': {
      count: 4,
      areaNames: ['NORTH WEST', 'NORTH MAIN', 'NORTH MAIN', 'NORTH EAST'],
    },
    'ne-corner': { count: 1, areaNames: ['AWAY CORNER'] },
    'east-end': { count: 2, areaNames: ['EAST END', 'EAST END'] },
    'se-corner': { count: 1, areaNames: ['SOUTH-EAST CORNER'] },
    'south-side': {
      count: 4,
      areaNames: ['SOUTH EAST', 'SOUTH MAIN', 'SOUTH MAIN', 'SOUTH WEST'],
    },
    'sw-corner': { count: 1, areaNames: ['HOME CORNER'] },
    'west-end': { count: 2, areaNames: ['WEST END', 'WEST END'] },
    'nw-corner': { count: 1, areaNames: ['NORTH-WEST CORNER'] },
  };

  let idx = 0;
  for (const seg of SEGMENTS) {
    const info = subCounts[seg.name];
    for (let i = 0; i < info.count; i++) {
      const tStart = seg.tStart + (seg.weight * i) / info.count;
      const tEnd = seg.tStart + (seg.weight * (i + 1)) / info.count;
      bays.push({
        bayIndex: idx,
        tStart,
        tEnd,
        tCenter: (tStart + tEnd) * 0.5,
        standArea: info.areaNames[i],
        segment: seg.name,
      });
      idx++;
    }
  }
  return bays;
})();

export interface StadiumSectionDef {
  id: string;
  sectionNumber: string;
  bayIndex: number;
  tier: 'lower' | 'upper';
  levelLabel: string;
  areaLabel: string;
  fullLabel: string;
  tStart: number;
  tEnd: number;
  tCenter: number;
  segment: BowlPoint['segment'];
  /** World-space midpoint of the section's seating deck */
  center3D: { x: number; y: number; z: number };
  /** Outward unit normal at section center */
  outwardNormal: { x: number; z: number };
  /** Ideal camera framing position in front of this section for Section Mode */
  sectionCamPos: { x: number; y: number; z: number };
  /** Ideal look-at target on this section for Section Mode */
  sectionCamTarget: { x: number; y: number; z: number };
  priceTier: 'prime' | 'club' | 'sideline' | 'corner' | 'end';
}

/**
 * Measure exact arc-length (in meters) along a canonical [tStart, tEnd] span at radialOffset d.
 */
export function measureBowlArcLength(tStart: number, tEnd: number, radialOffset: number, steps = 12): number {
  let total = 0;
  let prev = sampleBowlPoint(tStart, radialOffset);
  for (let i = 1; i <= steps; i++) {
    const t = tStart + ((tEnd - tStart) * i) / steps;
    const cur = sampleBowlPoint(t, radialOffset);
    total += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    prev = cur;
  }
  return total;
}

/**
 * All 32 numbered sections around the oval bowl:
 *  - Lower Bowl: 101..116
 *  - Upper Club Level: 201..216 (including 205 AWAY CORNER • CLUB LEVEL)
 */
export const STADIUM_SECTIONS: StadiumSectionDef[] = (() => {
  const sections: StadiumSectionDef[] = [];
  const tiers: ('lower' | 'upper')[] = ['lower', 'upper'];

  for (const tier of tiers) {
    const cfg = tier === 'lower' ? STADIUM_DIMS.lowerTier : STADIUM_DIMS.upperTier;
    const midD = cfg.startOffset + (cfg.rows * 0.5) * cfg.stepDepth;
    const midY = cfg.startY + (cfg.rows * 0.5 + 0.5) * cfg.stepHeight;

    for (const bay of BOWL_BAYS) {
      const num = tier === 'lower' ? 101 + bay.bayIndex : 201 + bay.bayIndex;
      const sectionNumber = String(num);
      const pt = sampleBowlPoint(bay.tCenter, midD);

      // Pull camera cleanly into the bowl facing the section squarely, staying below roof canopy
      const camPullIn = tier === 'lower' ? 28 : 34;
      const camX = pt.x - pt.nx * camPullIn;
      const camZ = pt.z - pt.nz * camPullIn;
      const camY = tier === 'lower' ? midY + 7.5 : midY + 4.8;

      const isCenterSideline =
        bay.bayIndex === 1 || bay.bayIndex === 2 || bay.bayIndex === 9 || bay.bayIndex === 10;
      const isSideline = bay.segment === 'north-side' || bay.segment === 'south-side';
      const isCorner = bay.segment.endsWith('-corner');

      let priceTier: StadiumSectionDef['priceTier'] = 'end';
      if (tier === 'upper' && isCenterSideline) priceTier = 'club';
      else if (tier === 'lower' && isCenterSideline) priceTier = 'prime';
      else if (isSideline) priceTier = 'sideline';
      else if (isCorner) priceTier = 'corner';

      sections.push({
        id: `sec-${sectionNumber}`,
        sectionNumber,
        bayIndex: bay.bayIndex,
        tier,
        levelLabel: cfg.label,
        areaLabel: bay.standArea,
        fullLabel: `${bay.standArea} • ${cfg.label}`,
        tStart: bay.tStart,
        tEnd: bay.tEnd,
        tCenter: bay.tCenter,
        segment: bay.segment,
        center3D: { x: pt.x, y: midY, z: pt.z },
        outwardNormal: { x: pt.nx, z: pt.nz },
        sectionCamPos: { x: camX, y: camY, z: camZ },
        sectionCamTarget: { x: pt.x, y: midY + 0.6, z: pt.z },
        priceTier,
      });
    }
  }
  return sections;
})();

/**
 * Compute exact curved roof elevation Y for any radial offset d between roofInnerOffset and roofOuterOffset.
 */
export function sampleRoofHeight(radialOffset: number): number {
  const { roofInnerOffset, roofInnerY, roofPeakOffset, roofPeakY, roofOuterOffset, roofOuterY } = STADIUM_DIMS;
  const u = Math.max(0, Math.min(1, (radialOffset - roofInnerOffset) / (roofOuterOffset - roofInnerOffset)));
  // Smooth quadratic Bezier arc peaking near roofPeakOffset
  const tPeak = (roofPeakOffset - roofInnerOffset) / (roofOuterOffset - roofInnerOffset);
  // Solve quadratic control point yCtrl so B(tPeak) = roofPeakY
  const oneMinus = 1 - tPeak;
  const yCtrl = (roofPeakY - oneMinus * oneMinus * roofInnerY - tPeak * tPeak * roofOuterY) / (2 * oneMinus * tPeak);
  return (1 - u) * (1 - u) * roofInnerY + 2 * (1 - u) * u * yCtrl + u * u * roofOuterY;
}
