import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STADIUM_SECTIONS, StadiumSectionDef } from '../data/stadiumLayout';
import { Seat } from '../types';

export type CameraStage = 'overview' | 'section' | 'seat_pov';

interface FlightState {
  active: boolean;
  elapsed: number;
  duration: number;
  p0: THREE.Vector3;
  pCtrl: THREE.Vector3; // Quadratic Bezier control point for graceful arc (prevents roof/seat clipping)
  p2: THREE.Vector3;
  look0: THREE.Vector3;
  look2: THREE.Vector3;
  fov0: number;
  fov2: number;
  onComplete?: () => void;
}

export interface FirstPersonAngles {
  yawDeg: number;
  pitchDeg: number;
}

/**
 * 3-Stage Smooth Camera State Machine for 3D Stadium Exploration:
 *  1. OVERVIEW  — Elevated isometric/orbital aerial view of the full stadium.
 *  2. SECTION   — Curved smooth flight facing a clicked section's seating block.
 *  3. SEAT_POV  — Smooth flight directly into the spectator's eye-level position
 *                 above the clicked seat, facing pitch center with safely clamped
 *                 damped first-person head-turn controls.
 */
export class StadiumCameraStateMachine {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly domElement: HTMLElement;

  private stage: CameraStage = 'overview';
  private activeSectionId: string | null = null;
  private activeSeat: Seat | null = null;

  private flight: FlightState | null = null;

  // First-person SEAT_POV state (smoothly damped, strictly clamped so camera never clips seat/walls)
  private fpEyePos = new THREE.Vector3();
  private fpBaseYaw = 0;
  private fpBasePitch = 0;
  private fpTargetYawOffset = 0;
  private fpTargetPitchOffset = 0;
  private fpCurrentYawOffset = 0;
  private fpCurrentPitchOffset = 0;
  private fpTargetFov = 58;
  private fpDragging = false;
  private fpLastPointer = { x: 0, y: 0 };

  // Reusable scratch vectors (zero per-frame GC allocation)
  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  private onStageChange?: (stage: CameraStage, sectionId: string | null, seat: Seat | null) => void;
  private onFirstPersonAngleChange?: (angles: FirstPersonAngles) => void;

  // Clamped safe human seated head-turn envelope
  private static readonly MAX_YAW_RAD = THREE.MathUtils.degToRad(74);
  private static readonly MIN_PITCH_RAD = THREE.MathUtils.degToRad(-24);
  private static readonly MAX_PITCH_RAD = THREE.MathUtils.degToRad(32);

  // Iconic Velmora Park aerial overview framing
  public static readonly OVERVIEW_POS = new THREE.Vector3(-42, 86, 118);
  public static readonly OVERVIEW_TARGET = new THREE.Vector3(0, 3, -2);
  public static readonly OVERVIEW_FOV = 38;

  constructor(
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    domElement: HTMLElement,
    callbacks?: {
      onStageChange?: (stage: CameraStage, sectionId: string | null, seat: Seat | null) => void;
      onFirstPersonAngleChange?: (angles: FirstPersonAngles) => void;
    }
  ) {
    this.camera = camera;
    this.controls = controls;
    this.domElement = domElement;
    this.onStageChange = callbacks?.onStageChange;
    this.onFirstPersonAngleChange = callbacks?.onFirstPersonAngleChange;

    this.configureOrbitForOverview();
    this.domElement.addEventListener('pointerdown', this.handleFpPointerDown);
    this.domElement.addEventListener('pointermove', this.handleFpPointerMove);
    this.domElement.addEventListener('pointerup', this.handleFpPointerUp);
    this.domElement.addEventListener('pointercancel', this.handleFpPointerUp);
    this.domElement.addEventListener('wheel', this.handleFpWheel, { passive: false });
  }

  public getStage(): CameraStage {
    return this.stage;
  }

  public getActiveSectionId(): string | null {
    return this.activeSectionId;
  }

  public getActiveSeat(): Seat | null {
    return this.activeSeat;
  }

  public isFlying(): boolean {
    return Boolean(this.flight?.active);
  }

  /**
   * Stage 1: Smooth flight back to full-stadium orbital OVERVIEW.
   */
  public goToOverview(duration = 1.05): void {
    const prevStage = this.stage;
    this.stage = 'overview';
    this.activeSectionId = null;
    this.fpDragging = false;
    this.controls.enabled = false;

    const startPos = this.camera.position.clone();
    const startLook = this.getCurrentLookTarget();
    const endPos = StadiumCameraStateMachine.OVERVIEW_POS.clone();
    const endLook = StadiumCameraStateMachine.OVERVIEW_TARGET.clone();

    // Lift arc gracefully above the roof canopy when exiting from inside the bowl
    const ctrl = startPos.clone().lerp(endPos, 0.5);
    ctrl.y = Math.max(ctrl.y + (prevStage === 'seat_pov' ? 28 : 16), 44);

    this.launchFlight({
      duration,
      p0: startPos,
      pCtrl: ctrl,
      p2: endPos,
      look0: startLook,
      look2: endLook,
      fov0: this.camera.fov,
      fov2: StadiumCameraStateMachine.OVERVIEW_FOV,
      onComplete: () => {
        this.configureOrbitForOverview();
        this.controls.target.copy(endLook);
        this.controls.enabled = true;
        this.controls.update();
      },
    });

    this.onStageChange?.('overview', null, this.activeSeat);
  }

  /**
   * Stage 2: Smooth curved flight into SECTION view facing the chosen sector's rows.
   */
  public goToSection(sectionId: string, duration = 1.05): StadiumSectionDef | null {
    const def = STADIUM_SECTIONS.find((s) => s.id === sectionId);
    if (!def) return null;

    const prevStage = this.stage;
    this.stage = 'section';
    this.activeSectionId = sectionId;
    this.fpDragging = false;
    this.controls.enabled = false;

    const startPos = this.camera.position.clone();
    const startLook = this.getCurrentLookTarget();
    const endPos = new THREE.Vector3(def.sectionCamPos.x, def.sectionCamPos.y, def.sectionCamPos.z);
    const endLook = new THREE.Vector3(
      def.sectionCamTarget.x,
      def.sectionCamTarget.y,
      def.sectionCamTarget.z
    );

    // Graceful arc: when entering from Overview, glide inward through open stadium oculus;
    // when backing out of SEAT_POV, sweep smoothly backward toward pitch center before turning back to face the rows.
    const ctrl = startPos.clone().lerp(endPos, 0.5);
    if (prevStage === 'overview') {
      ctrl.x *= 0.45;
      ctrl.z *= 0.45;
      ctrl.y = Math.max(36, (startPos.y + endPos.y) * 0.52);
    } else if (prevStage === 'seat_pov') {
      ctrl.y = Math.max(startPos.y, endPos.y) + 4.5;
    } else {
      ctrl.x *= 0.55;
      ctrl.z *= 0.55;
      ctrl.y = Math.max(startPos.y, endPos.y) + 6;
    }

    this.launchFlight({
      duration,
      p0: startPos,
      pCtrl: ctrl,
      p2: endPos,
      look0: startLook,
      look2: endLook,
      fov0: this.camera.fov,
      fov2: 46,
      onComplete: () => {
        this.configureOrbitForSection();
        this.controls.target.copy(endLook);
        this.controls.enabled = true;
        this.controls.update();
      },
    });

    this.onStageChange?.('section', sectionId, this.activeSeat);
    return def;
  }

  /**
   * Stage 3: Smooth flight directly into SEAT_POV eye-level position above the clicked seat,
   * rotating smoothly to face the center of the pitch with constrained first-person look.
   */
  public goToSeatPov(seat: Seat, duration = 1.15): void {
    const prevStage = this.stage;
    this.stage = 'seat_pov';
    this.activeSectionId = seat.sectorId;
    this.activeSeat = seat;
    this.fpDragging = false;
    this.controls.enabled = false;

    const startPos = this.camera.position.clone();
    const startLook = this.getCurrentLookTarget();

    // Eye level cleanly above seat cushion, nudged slightly forward of the seatback so it never clips backrest
    const base = seat.seatBase3D ?? {
      x: seat.position3D.x,
      y: seat.position3D.y - 1.05,
      z: seat.position3D.z,
    };
    const fwd = seat.seatForward3D ?? { x: -base.x, y: 0, z: -base.z };
    const fwdLen = Math.hypot(fwd.x, fwd.z) || 1;
    const fx = fwd.x / fwdLen;
    const fz = fwd.z / fwdLen;

    const endPos = new THREE.Vector3(
      base.x + fx * 0.14,
      base.y + 1.18, // realistic seated eye height above concrete tread (cushion top ~0.40 + 0.78m seated eye)
      base.z + fz * 0.14
    );

    // Natural forward gaze toward pitch center (y=1.4m)
    const endLook = new THREE.Vector3(seat.lookAt3D.x, seat.lookAt3D.y, seat.lookAt3D.z);

    // Compute exact base yaw/pitch for first-person head-turn limits
    this.fpEyePos.copy(endPos);
    const dir = endLook.clone().sub(endPos);
    const dist = dir.length() || 1;
    this.fpBaseYaw = Math.atan2(dir.x, dir.z);
    this.fpBasePitch = Math.asin(THREE.MathUtils.clamp(dir.y / dist, -0.95, 0.95));
    this.fpTargetYawOffset = 0;
    this.fpTargetPitchOffset = 0;
    this.fpCurrentYawOffset = 0;
    this.fpCurrentPitchOffset = 0;
    this.fpTargetFov = 58;
    this.onFirstPersonAngleChange?.({ yawDeg: 0, pitchDeg: 0 });

    // Smooth curved arc into the seat so the camera swoops over front rows without clipping backrests
    const ctrl = startPos.clone().lerp(endPos, 0.52);
    if (prevStage === 'seat_pov') {
      // Hop smoothly over rows between two seats
      ctrl.x += fx * 3.5;
      ctrl.z += fz * 3.5;
      ctrl.y = Math.max(startPos.y, endPos.y) + 3.2;
    } else if (prevStage === 'section') {
      // Swoop gently forward & slightly elevated before settling into eye-level
      ctrl.y = Math.max(startPos.y, endPos.y) + 2.8;
    } else {
      // Coming straight from Overview: dive cleanly inside the oculus first
      ctrl.x = endPos.x + fx * 22;
      ctrl.z = endPos.z + fz * 22;
      ctrl.y = Math.max(endPos.y + 12, 30);
    }

    this.launchFlight({
      duration,
      p0: startPos,
      pCtrl: ctrl,
      p2: endPos,
      look0: startLook,
      look2: endLook,
      fov0: this.camera.fov,
      fov2: this.fpTargetFov,
      onComplete: () => {
        this.camera.position.copy(this.fpEyePos);
        this.applyFirstPersonLook();
      },
    });

    this.onStageChange?.('seat_pov', seat.sectorId, seat);
  }

  /**
   * Step back one stage smoothly: SEAT_POV -> SECTION -> OVERVIEW.
   */
  public goBack(): void {
    if (this.stage === 'seat_pov') {
      if (this.activeSectionId) {
        this.goToSection(this.activeSectionId, 0.95);
      } else {
        this.goToOverview(1.0);
      }
      return;
    }
    if (this.stage === 'section') {
      this.goToOverview(1.0);
    }
  }

  /**
   * Reset current stage's camera angle/zoom cleanly.
   */
  public resetCurrentView(): void {
    if (this.stage === 'seat_pov') {
      this.fpTargetYawOffset = 0;
      this.fpTargetPitchOffset = 0;
      this.fpTargetFov = 58;
      this.onFirstPersonAngleChange?.({ yawDeg: 0, pitchDeg: 0 });
    } else if (this.stage === 'section' && this.activeSectionId) {
      this.goToSection(this.activeSectionId, 0.75);
    } else {
      this.goToOverview(0.85);
    }
  }

  /**
   * Zoom control (dolly distance in OVERVIEW/SECTION, optical FOV zoom in SEAT_POV).
   */
  public zoomBy(factor: number): void {
    if (this.stage === 'seat_pov') {
      this.fpTargetFov = THREE.MathUtils.clamp(this.fpTargetFov * factor, 34, 74);
      return;
    }
    if (this.flight?.active) {
      this.flight.active = false;
      this.controls.enabled = true;
    }
    const offset = this.camera.position.clone().sub(this.controls.target);
    const nextLen = THREE.MathUtils.clamp(
      offset.length() * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    );
    offset.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /**
   * Cancel an active flight only in OVERVIEW/SECTION if user intentionally grabs orbit.
   */
  public cancelOrbitFlightOnDrag(): void {
    if (this.stage !== 'seat_pov' && this.flight?.active) {
      this.flight.active = false;
      this.controls.enabled = true;
    }
  }

  public update(dt: number): void {
    if (this.flight?.active) {
      const f = this.flight;
      f.elapsed += dt;
      const rawT = Math.min(1, f.elapsed / f.duration);
      // Smooth quintic ease-in-out for cinema-grade camera acceleration/deceleration
      const t =
        rawT < 0.5
          ? 16 * rawT * rawT * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 5) / 2;

      // Quadratic Bezier position: (1-t)^2 P0 + 2(1-t)t PCtrl + t^2 P2
      const inv = 1 - t;
      this.tmpPos
        .set(0, 0, 0)
        .addScaledVector(f.p0, inv * inv)
        .addScaledVector(f.pCtrl, 2 * inv * t)
        .addScaledVector(f.p2, t * t);

      this.tmpLook.lerpVectors(f.look0, f.look2, t);

      this.camera.position.copy(this.tmpPos);
      this.camera.lookAt(this.tmpLook);
      this.controls.target.copy(this.tmpLook);

      this.camera.fov = THREE.MathUtils.lerp(f.fov0, f.fov2, t);
      this.camera.updateProjectionMatrix();

      if (rawT >= 1) {
        f.active = false;
        f.onComplete?.();
      }
      return;
    }

    if (this.stage === 'seat_pov') {
      // Smooth exponential damping for silky first-person head turn & optical FOV zoom
      const damp = 1 - Math.exp(-12 * dt);
      this.fpCurrentYawOffset = THREE.MathUtils.lerp(
        this.fpCurrentYawOffset,
        this.fpTargetYawOffset,
        damp
      );
      this.fpCurrentPitchOffset = THREE.MathUtils.lerp(
        this.fpCurrentPitchOffset,
        this.fpTargetPitchOffset,
        damp
      );

      if (Math.abs(this.camera.fov - this.fpTargetFov) > 0.04) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.fpTargetFov, damp);
        this.camera.updateProjectionMatrix();
      }

      this.camera.position.copy(this.fpEyePos);
      this.applyFirstPersonLook();
      return;
    }

    this.controls.update();
  }

  private applyFirstPersonLook(): void {
    const yaw = this.fpBaseYaw + this.fpCurrentYawOffset;
    const pitch = THREE.MathUtils.clamp(
      this.fpBasePitch + this.fpCurrentPitchOffset,
      -0.88,
      0.72
    );
    const lookDist = 32;
    this.tmpLook.set(
      this.fpEyePos.x + Math.cos(pitch) * Math.sin(yaw) * lookDist,
      this.fpEyePos.y + Math.sin(pitch) * lookDist,
      this.fpEyePos.z + Math.cos(pitch) * Math.cos(yaw) * lookDist
    );
    this.camera.lookAt(this.tmpLook);
  }

  private getCurrentLookTarget(): THREE.Vector3 {
    if (this.stage === 'seat_pov') {
      const yaw = this.fpBaseYaw + this.fpCurrentYawOffset;
      const pitch = THREE.MathUtils.clamp(
        this.fpBasePitch + this.fpCurrentPitchOffset,
        -0.88,
        0.72
      );
      return new THREE.Vector3(
        this.camera.position.x + Math.cos(pitch) * Math.sin(yaw) * 40,
        this.camera.position.y + Math.sin(pitch) * 40,
        this.camera.position.z + Math.cos(pitch) * Math.cos(yaw) * 40
      );
    }
    this.camera.getWorldDirection(this.tmpDir);
    const dist = Math.max(12, this.camera.position.distanceTo(this.controls.target));
    return this.camera.position.clone().addScaledVector(this.tmpDir, dist);
  }

  private launchFlight(config: Omit<FlightState, 'active' | 'elapsed'>): void {
    this.flight = {
      active: true,
      elapsed: 0,
      ...config,
    };
  }

  private configureOrbitForOverview(): void {
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = 42;
    this.controls.maxDistance = 240;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = Math.PI * 0.46;
  }

  private configureOrbitForSection(): void {
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.45;
    this.controls.zoomSpeed = 0.75;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 54;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.56;
  }

  // First-person pointer drag handlers (active exclusively in SEAT_POV stage)
  private handleFpPointerDown = (e: PointerEvent): void => {
    if (this.stage !== 'seat_pov' || this.flight?.active) return;
    this.fpDragging = true;
    this.fpLastPointer = { x: e.clientX, y: e.clientY };
    this.domElement.style.cursor = 'grabbing';
    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  private handleFpPointerMove = (e: PointerEvent): void => {
    if (this.stage !== 'seat_pov') return;
    if (!this.fpDragging) {
      if (!this.flight?.active) {
        this.domElement.style.cursor = 'grab';
      }
      return;
    }

    const dx = e.clientX - this.fpLastPointer.x;
    const dy = e.clientY - this.fpLastPointer.y;
    this.fpLastPointer = { x: e.clientX, y: e.clientY };

    // Natural drag-to-look sensitivity with safe seated head-turn clamping
    this.fpTargetYawOffset = THREE.MathUtils.clamp(
      this.fpTargetYawOffset + dx * 0.0038,
      -StadiumCameraStateMachine.MAX_YAW_RAD,
      StadiumCameraStateMachine.MAX_YAW_RAD
    );
    this.fpTargetPitchOffset = THREE.MathUtils.clamp(
      this.fpTargetPitchOffset + dy * 0.0032,
      StadiumCameraStateMachine.MIN_PITCH_RAD,
      StadiumCameraStateMachine.MAX_PITCH_RAD
    );

    this.onFirstPersonAngleChange?.({
      yawDeg: Math.round(THREE.MathUtils.radToDeg(this.fpTargetYawOffset)),
      pitchDeg: Math.round(THREE.MathUtils.radToDeg(this.fpTargetPitchOffset)),
    });
  };

  private handleFpPointerUp = (e: PointerEvent): void => {
    if (!this.fpDragging) return;
    this.fpDragging = false;
    if (this.stage === 'seat_pov') {
      this.domElement.style.cursor = 'grab';
    }
    try {
      this.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  private handleFpWheel = (e: WheelEvent): void => {
    if (this.stage !== 'seat_pov') return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? 1.06 : 0.94;
    this.fpTargetFov = THREE.MathUtils.clamp(this.fpTargetFov * delta, 34, 74);
  };

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handleFpPointerDown);
    this.domElement.removeEventListener('pointermove', this.handleFpPointerMove);
    this.domElement.removeEventListener('pointerup', this.handleFpPointerUp);
    this.domElement.removeEventListener('pointercancel', this.handleFpPointerUp);
    this.domElement.removeEventListener('wheel', this.handleFpWheel);
  }
}
