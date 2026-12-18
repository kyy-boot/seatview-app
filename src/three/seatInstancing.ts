import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Seat } from '../types';
import { STADIUM_DIMS, STADIUM_SECTIONS, StadiumSectionDef, sampleBowlPoint } from '../data/stadiumLayout';

export type InteractionMode = 'overview' | 'section' | 'seat_pov';

export interface SectionSummary {
  sectionId: string;
  sectionNumber: string;
  areaLabel: string;
  levelLabel: string;
  fullLabel: string;
  totalSeats: number;
  availableSeats: number;
  minPrice: number;
  center3D: THREE.Vector3;
}

// Pre-allocated color palette matching Velmora Park night aesthetic
const COL_OVERVIEW_LOWER = new THREE.Color('#2f5057');
const COL_OVERVIEW_UPPER = new THREE.Color('#385d64');
const COL_OVERVIEW_SOLD = new THREE.Color('#1d2d34');
const COL_OVERVIEW_HOVER_AVAIL = new THREE.Color('#6cf7da'); // luminous cyan/mint glow
const COL_OVERVIEW_HOVER_SOLD = new THREE.Color('#2b5254');

const COL_SECTION_DIM_OTHER = new THREE.Color('#1e3238');
const COL_SECTION_AVAILABLE = new THREE.Color('#6df5ca'); // glowing vibrant mint
const COL_SECTION_SOLD = new THREE.Color('#141c23'); // dark recessed sold seat
const COL_SEAT_HOVER = new THREE.Color('#fff7cc'); // bright warm white-gold
const COL_SEAT_SELECTED = new THREE.Color('#ffec8b'); // radiant golden-white beacon

/**
 * Ergonomic modern stadium seat (pedestal + cushion + angled backrest) merged into 1 lightweight geometry (~36 tris).
 * Origin sits on concrete tread (y=0), facing +Z toward the pitch.
 */
function createSculptedSeatGeometry(): THREE.BufferGeometry {
  const pedestal = new THREE.BoxGeometry(0.64, 0.24, 0.34);
  pedestal.translate(0, 0.12, -0.05);

  const cushion = new THREE.BoxGeometry(0.98, 0.16, 0.56);
  cushion.translate(0, 0.32, 0.06);

  const backrest = new THREE.BoxGeometry(0.98, 0.66, 0.14);
  backrest.rotateX(-0.18);
  backrest.translate(0, 0.65, -0.22);

  const merged = mergeGeometries([pedestal, cushion, backrest], false);
  pedestal.dispose();
  cushion.dispose();
  backrest.dispose();
  return merged;
}

/**
 * Curved sloped collider surface covering a single section's seating plane for instant, flicker-free Overview hover.
 */
function createSectionColliderGeometry(sec: StadiumSectionDef): THREE.BufferGeometry {
  const tierCfg = sec.tier === 'lower' ? STADIUM_DIMS.lowerTier : STADIUM_DIMS.upperTier;
  const d0 = tierCfg.startOffset;
  const d1 = tierCfg.startOffset + tierCfg.rows * tierCfg.stepDepth;
  const y0 = tierCfg.startY + tierCfg.stepHeight + 0.55;
  const y1 = tierCfg.startY + tierCfg.rows * tierCfg.stepHeight + 0.85;

  const tSteps = 10;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tSteps; i++) {
    const t = sec.tStart + ((sec.tEnd - sec.tStart) * i) / tSteps;
    const p0 = sampleBowlPoint(t, d0);
    const p1 = sampleBowlPoint(t, d1);
    positions.push(p0.x, y0, p0.z);
    positions.push(p1.x, y1, p1.z);

    if (i < tSteps) {
      const a = i * 2;
      const b = (i + 1) * 2;
      const c = (i + 1) * 2 + 1;
      const d = i * 2 + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export class StadiumSeatManager {
  public readonly group = new THREE.Group();
  public readonly seatMesh: THREE.InstancedMesh;

  private readonly seats: Seat[];
  private readonly seatIndexById = new Map<string, number>();
  private readonly sectionSeatIndices = new Map<string, number[]>();
  private readonly sectionMetaById = new Map<string, StadiumSectionDef>();
  private readonly sectionColliders: THREE.Mesh[] = [];
  private readonly colliderMat: THREE.MeshBasicMaterial;

  // Lightweight invisible raycast hit-mesh holding ONLY the active section's seats (~160-260 instances)
  private activeHitMesh: THREE.InstancedMesh | null = null;
  private activeHitGeo: THREE.BoxGeometry;
  private activeHitToGlobal: Int32Array = new Int32Array(0);

  private readonly seatGeo: THREE.BufferGeometry;
  private readonly seatMat: THREE.MeshStandardMaterial;
  private readonly glowArray: Float32Array;
  private readonly glowAttr: THREE.InstancedBufferAttribute;
  private readonly seatMatrices: Float32Array;

  // Live state
  private soldSeatIds: Set<string>;
  private selectedSeatIds: Set<string>;
  private mode: InteractionMode = 'overview';
  private hoveredSectionId: string | null = null;
  private activeSectionId: string | null = null;
  private hoveredSeatIndex: number = -1;
  private activeSeatIndex: number = -1;

  constructor(seats: Seat[], soldSeatIds: Set<string>, selectedSeatIds: Set<string>) {
    this.seats = seats;
    this.soldSeatIds = new Set(soldSeatIds);
    this.selectedSeatIds = new Set(selectedSeatIds);

    STADIUM_SECTIONS.forEach((sec) => {
      this.sectionMetaById.set(sec.id, sec);
      this.sectionSeatIndices.set(sec.id, []);
    });

    const count = seats.length;
    this.seatGeo = createSculptedSeatGeometry();
    this.glowArray = new Float32Array(count);
    this.glowAttr = new THREE.InstancedBufferAttribute(this.glowArray, 1);
    this.glowAttr.setUsage(THREE.DynamicDrawUsage);
    this.seatGeo.setAttribute('aGlow', this.glowAttr);

    // Lit PBR material with per-instance HDR emissive boost driven by `aGlow`
    this.seatMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.08,
    });
    this.seatMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aGlow;\nvarying float vSeatGlow;'
        )
        .replace('#include <color_vertex>', '#include <color_vertex>\nvSeatGlow = aGlow;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSeatGlow;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSeatGlow;'
        );
    };
    this.seatMat.customProgramCacheKey = () => 'stadium-seat-glow-v1';

    this.seatMesh = new THREE.InstancedMesh(this.seatGeo, this.seatMat, count);
    this.seatMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    this.seatMatrices = new Float32Array(count * 16);

    for (let i = 0; i < count; i++) {
      const s = seats[i];
      this.seatIndexById.set(s.id, i);
      const secArr = this.sectionSeatIndices.get(s.sectorId);
      if (secArr) secArr.push(i);

      const base = s.seatBase3D ?? { x: s.position3D.x, y: s.position3D.y - 1.05, z: s.position3D.z };
      const fwd = s.seatForward3D ?? { x: -base.x, y: 0, z: -base.z };

      dummy.position.set(base.x, base.y, base.z);
      dummy.lookAt(base.x + fwd.x, base.y, base.z + fwd.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      this.seatMesh.setMatrixAt(i, dummy.matrix);
      dummy.matrix.toArray(this.seatMatrices, i * 16);
      this.seatMesh.setColorAt(i, COL_OVERVIEW_LOWER);
    }

    this.seatMesh.instanceMatrix.needsUpdate = true;
    if (this.seatMesh.instanceColor) {
      this.seatMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.seatMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.seatMesh);

    // Invisible zero-overdraw material for fast section & seat raycasting
    this.colliderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const sec of STADIUM_SECTIONS) {
      const geo = createSectionColliderGeometry(sec);
      const mesh = new THREE.Mesh(geo, this.colliderMat);
      mesh.userData.sectionId = sec.id;
      this.sectionColliders.push(mesh);
      this.group.add(mesh);
    }

    // Reusable slightly padded hit-box for smooth individual seat hovering
    this.activeHitGeo = new THREE.BoxGeometry(1.24, 0.96, 0.78);
    this.activeHitGeo.translate(0, 0.48, -0.04);

    this.refreshAllColors();
  }

  public getSeatCount(): number {
    return this.seats.length;
  }

  public getSeatByIndex(index: number): Seat | null {
    return index >= 0 && index < this.seats.length ? this.seats[index] : null;
  }

  public getSectionSummary(sectionId: string): SectionSummary | null {
    const def = this.sectionMetaById.get(sectionId);
    const indices = this.sectionSeatIndices.get(sectionId);
    if (!def || !indices) return null;

    let available = 0;
    let minPrice = Infinity;
    for (let i = 0; i < indices.length; i++) {
      const seat = this.seats[indices[i]];
      if (!this.soldSeatIds.has(seat.id)) {
        available++;
        if (seat.price < minPrice) minPrice = seat.price;
      }
    }
    if (!Number.isFinite(minPrice) && indices.length > 0) {
      minPrice = this.seats[indices[0]].price;
    }

    return {
      sectionId: def.id,
      sectionNumber: def.sectionNumber,
      areaLabel: def.areaLabel,
      levelLabel: def.levelLabel,
      fullLabel: def.fullLabel,
      totalSeats: indices.length,
      availableSeats: available,
      minPrice: Number.isFinite(minPrice) ? minPrice : 0,
      center3D: new THREE.Vector3(def.center3D.x, def.center3D.y + 1.4, def.center3D.z),
    };
  }

  public setInteractionMode(mode: InteractionMode, activeSectionId: string | null): void {
    const sectionChanged = this.activeSectionId !== activeSectionId;
    const modeChanged = this.mode !== mode;
    this.mode = mode;
    this.activeSectionId = activeSectionId;

    if (mode !== 'overview') {
      this.hoveredSectionId = null;
    }
    if (mode !== 'section') {
      this.hoveredSeatIndex = -1;
    }

    if (sectionChanged) {
      this.rebuildActiveSectionHitMesh();
    }
    if (sectionChanged || modeChanged) {
      this.refreshAllColors();
    }
  }

  public updateSoldAndSelected(
    soldSeatIds: Set<string>,
    selectedSeatIds: Set<string>,
    activeSeatId: string | null
  ): void {
    this.soldSeatIds = new Set(soldSeatIds);
    this.selectedSeatIds = new Set(selectedSeatIds);
    this.activeSeatIndex = activeSeatId ? this.seatIndexById.get(activeSeatId) ?? -1 : -1;
    this.refreshAllColors();
  }

  public setHoveredSection(sectionId: string | null): boolean {
    if (this.hoveredSectionId === sectionId) return false;
    const prev = this.hoveredSectionId;
    this.hoveredSectionId = sectionId;

    // Fast targeted update: only repaint the previous and newly hovered sections!
    if (this.mode === 'overview') {
      if (prev) this.refreshSectionSeats(prev);
      if (sectionId) this.refreshSectionSeats(sectionId);
      this.commitColorBuffers();
    }
    return true;
  }

  public setHoveredSeatIndex(seatIndex: number): boolean {
    if (this.hoveredSeatIndex === seatIndex) return false;
    const prev = this.hoveredSeatIndex;
    this.hoveredSeatIndex = seatIndex;

    if (prev >= 0) this.applySingleSeatVisual(prev);
    if (seatIndex >= 0) this.applySingleSeatVisual(seatIndex);
    this.commitColorBuffers();
    return true;
  }

  /**
   * Raycast sections in Overview mode (tests 32 lightweight proxy quads: <0.05ms).
   */
  public raycastSection(raycaster: THREE.Raycaster): string | null {
    const hits = raycaster.intersectObjects(this.sectionColliders, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.sectionId as string) || null;
  }

  /**
   * Raycast individual seats inside the currently active section (<0.05ms).
   */
  public raycastActiveSectionSeat(
    raycaster: THREE.Raycaster
  ): { seatIndex: number; seat: Seat; isSold: boolean } | null {
    if (!this.activeHitMesh) return null;
    const hits = raycaster.intersectObject(this.activeHitMesh, false);
    if (hits.length === 0 || hits[0].instanceId === undefined) return null;
    const globalIdx = this.activeHitToGlobal[hits[0].instanceId];
    if (globalIdx === undefined || globalIdx < 0) return null;
    const seat = this.seats[globalIdx];
    return {
      seatIndex: globalIdx,
      seat,
      isSold: this.soldSeatIds.has(seat.id),
    };
  }

  private rebuildActiveSectionHitMesh(): void {
    if (this.activeHitMesh) {
      this.group.remove(this.activeHitMesh);
      this.activeHitMesh.dispose();
      this.activeHitMesh = null;
      this.activeHitToGlobal = new Int32Array(0);
    }

    if (!this.activeSectionId) return;
    const indices = this.sectionSeatIndices.get(this.activeSectionId);
    if (!indices || indices.length === 0) return;

    const hitMesh = new THREE.InstancedMesh(this.activeHitGeo, this.colliderMat, indices.length);
    const mat4 = new THREE.Matrix4();
    const mapping = new Int32Array(indices.length);

    for (let i = 0; i < indices.length; i++) {
      const globalIdx = indices[i];
      mapping[i] = globalIdx;
      mat4.fromArray(this.seatMatrices, globalIdx * 16);
      hitMesh.setMatrixAt(i, mat4);
    }
    hitMesh.instanceMatrix.needsUpdate = true;
    hitMesh.computeBoundingSphere();

    this.activeHitToGlobal = mapping;
    this.activeHitMesh = hitMesh;
    this.group.add(hitMesh);
  }

  private applySingleSeatVisual(index: number): void {
    const seat = this.seats[index];
    const isSold = this.soldSeatIds.has(seat.id);
    const isSelected = this.selectedSeatIds.has(seat.id) || index === this.activeSeatIndex;
    const isHoveredSeat = index === this.hoveredSeatIndex;

    if (this.mode === 'overview') {
      const isHoveredSec = seat.sectorId === this.hoveredSectionId;
      const isActiveSec = seat.sectorId === this.activeSectionId;

      if (isHoveredSec) {
        if (isSold) {
          this.seatMesh.setColorAt(index, COL_OVERVIEW_HOVER_SOLD);
          this.glowArray[index] = 0.28;
        } else {
          this.seatMesh.setColorAt(index, COL_OVERVIEW_HOVER_AVAIL);
          this.glowArray[index] = 1.05;
        }
      } else if (isActiveSec && isSelected) {
        this.seatMesh.setColorAt(index, COL_SEAT_SELECTED);
        this.glowArray[index] = 1.65;
      } else if (isSold) {
        this.seatMesh.setColorAt(index, COL_OVERVIEW_SOLD);
        this.glowArray[index] = 0.0;
      } else {
        const isUpper = seat.levelLabel === 'CLUB LEVEL';
        this.seatMesh.setColorAt(index, isUpper ? COL_OVERVIEW_UPPER : COL_OVERVIEW_LOWER);
        this.glowArray[index] = 0.08;
      }
      return;
    }

    if (this.mode === 'seat_pov') {
      // Natural realistic stadium seating tone when sitting in SEAT_POV (no distracting neon glare in foreground)
      const isUpper = seat.levelLabel === 'CLUB LEVEL';
      this.seatMesh.setColorAt(index, isUpper ? COL_OVERVIEW_UPPER : COL_OVERVIEW_LOWER);
      this.glowArray[index] = 0.04;
      return;
    }

    // SECTION mode
    const inActiveSection = seat.sectorId === this.activeSectionId;
    if (!inActiveSection) {
      this.seatMesh.setColorAt(index, isSold ? COL_SECTION_SOLD : COL_SECTION_DIM_OTHER);
      this.glowArray[index] = 0.02;
      return;
    }

    if (isSold) {
      this.seatMesh.setColorAt(index, COL_SECTION_SOLD);
      this.glowArray[index] = 0.0;
    } else if (isSelected) {
      this.seatMesh.setColorAt(index, COL_SEAT_SELECTED);
      this.glowArray[index] = 2.05;
    } else if (isHoveredSeat) {
      this.seatMesh.setColorAt(index, COL_SEAT_HOVER);
      this.glowArray[index] = 1.72;
    } else {
      this.seatMesh.setColorAt(index, COL_SECTION_AVAILABLE);
      this.glowArray[index] = 0.62;
    }
  }

  private refreshSectionSeats(sectionId: string): void {
    const indices = this.sectionSeatIndices.get(sectionId);
    if (!indices) return;
    for (let i = 0; i < indices.length; i++) {
      this.applySingleSeatVisual(indices[i]);
    }
  }

  public refreshAllColors(): void {
    const count = this.seats.length;
    for (let i = 0; i < count; i++) {
      this.applySingleSeatVisual(i);
    }
    this.commitColorBuffers();
  }

  private commitColorBuffers(): void {
    if (this.seatMesh.instanceColor) {
      this.seatMesh.instanceColor.needsUpdate = true;
    }
    this.glowAttr.needsUpdate = true;
  }

  public dispose(): void {
    if (this.activeHitMesh) {
      this.activeHitMesh.dispose();
    }
    this.activeHitGeo.dispose();
    this.sectionColliders.forEach((m) => m.geometry.dispose());
    this.colliderMat.dispose();
    this.seatMesh.dispose();
    this.seatGeo.dispose();
    this.seatMat.dispose();
  }
}
