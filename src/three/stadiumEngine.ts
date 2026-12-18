import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildStadiumGeometry, StadiumGeometryHandles } from './stadiumGeometry';
import { InteractionMode, SectionSummary, StadiumSeatManager } from './seatInstancing';
import {
  CameraStage,
  FirstPersonAngles,
  StadiumCameraStateMachine,
} from './cameraStateMachine';
import { Seat } from '../types';

export interface HoveredSectionOverlay extends SectionSummary {
  screenX: number;
  screenY: number;
}

export interface StadiumEngineOptions {
  container: HTMLElement;
  stadiumName: string;
  ribbonText: string;
  homeCode: string;
  awayCode: string;
  seats: Seat[];
  soldSeatIds: Set<string>;
  selectedSeatIds: Set<string>;
  activeSeatId: string | null;
  initialNightMode?: boolean;
  onFpsUpdate?: (fps: number) => void;
  onModeChange?: (mode: InteractionMode, section: SectionSummary | null, seat: Seat | null) => void;
  onHoverSection?: (overlay: HoveredSectionOverlay | null) => void;
  onHoverSeat?: (seat: Seat | null, screenPos: { x: number; y: number } | null) => void;
  onSelectSeat?: (seat: Seat) => void;
  onFirstPersonAngleChange?: (angles: FirstPersonAngles) => void;
}

export class StadiumEngine {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private controls: OrbitControls;
  private cameraMachine: StadiumCameraStateMachine;
  private stadium: StadiumGeometryHandles;
  private seatManager: StadiumSeatManager;

  // Lighting refs for smooth Night / Day transitions
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private keyDirLight: THREE.DirectionalLight;
  private rimDirLight: THREE.DirectionalLight;
  private pitchSpots: THREE.SpotLight[] = [];

  private isNight: boolean;
  private nightColor = new THREE.Color(0x070a0f);
  private dayColor = new THREE.Color(0x4f83c4);
  private targetBgColor = new THREE.Color();

  // Interaction & raycasting state
  private mode: InteractionMode = 'overview';
  private hoveredSectionId: string | null = null;
  private hoveredSeatId: string | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;
  private projVec = new THREE.Vector3();

  // Callbacks
  private onFpsUpdate?: (fps: number) => void;
  private onModeChange?: (mode: InteractionMode, section: SectionSummary | null, seat: Seat | null) => void;
  private onHoverSection?: (overlay: HoveredSectionOverlay | null) => void;
  private onHoverSeat?: (seat: Seat | null, screenPos: { x: number; y: number } | null) => void;
  private onSelectSeat?: (seat: Seat) => void;

  private clock = new THREE.Clock();
  private rafId = 0;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  // Lightweight FPS tracker
  private fpsFrames = 0;
  private fpsAccum = 0;

  constructor(options: StadiumEngineOptions) {
    this.container = options.container;
    this.isNight = options.initialNightMode ?? true;
    this.onFpsUpdate = options.onFpsUpdate;
    this.onModeChange = options.onModeChange;
    this.onHoverSection = options.onHoverSection;
    this.onHoverSeat = options.onHoverSeat;
    this.onSelectSeat = options.onSelectSeat;

    const width = this.container.clientWidth || 1024;
    const height = this.container.clientHeight || 640;

    // 1. Scene & Moody Night Fog
    this.scene = new THREE.Scene();
    const initColor = this.isNight ? this.nightColor : this.dayColor;
    this.scene.background = initColor.clone();
    this.scene.fog = new THREE.FogExp2(initColor.getHex(), this.isNight ? 0.0028 : 0.0012);

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(
      StadiumCameraStateMachine.OVERVIEW_FOV,
      width / height,
      0.22,
      650
    );
    this.camera.position.copy(StadiumCameraStateMachine.OVERVIEW_POS);

    // 3. Renderer (ACES Filmic Tone Mapping)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isNight ? 1.08 : 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // 4. HDR HalfFloat EffectComposer + Selective Soft UnrealBloomPass + OutputPass
    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, renderTarget);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.isNight ? 0.34 : 0.1,
      0.55,
      1.02
    );
    const outputPass = new OutputPass();

    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    // 5. Damped OrbitControls + 3-Stage Smooth Camera State Machine (Phase 3)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(StadiumCameraStateMachine.OVERVIEW_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.update();

    this.cameraMachine = new StadiumCameraStateMachine(
      this.camera,
      this.controls,
      this.renderer.domElement,
      {
        onStageChange: (stage: CameraStage, sectionId: string | null, seat: Seat | null) => {
          this.mode = stage;
          this.hoveredSectionId = null;
          this.hoveredSeatId = null;
          this.onHoverSection?.(null);
          this.onHoverSeat?.(null, null);
          this.seatManager.setInteractionMode(stage, sectionId);
          const summary = sectionId ? this.seatManager.getSectionSummary(sectionId) : null;
          this.onModeChange?.(stage, summary, seat);
        },
        onFirstPersonAngleChange: options.onFirstPersonAngleChange,
      }
    );

    // 6. Moody Night Lighting Rig
    this.ambientLight = new THREE.AmbientLight(0x9fb6d4, this.isNight ? 0.24 : 0.65);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(
      this.isNight ? 0x3b4e6b : 0xbfe0ff,
      this.isNight ? 0x0b1016 : 0x26382b,
      this.isNight ? 0.62 : 0.95
    );
    this.scene.add(this.hemiLight);

    this.keyDirLight = new THREE.DirectionalLight(0xfff6e8, this.isNight ? 1.55 : 2.1);
    this.keyDirLight.position.set(32, 92, 42);
    this.scene.add(this.keyDirLight);

    this.rimDirLight = new THREE.DirectionalLight(0x7ca7d9, this.isNight ? 0.45 : 0.55);
    this.rimDirLight.position.set(-68, 52, -74);
    this.scene.add(this.rimDirLight);

    const spotConfigs: { pos: [number, number, number]; target: [number, number, number] }[] = [
      { pos: [-38, 28, -32], target: [-20, 0, -8] },
      { pos: [38, 28, -32], target: [20, 0, -8] },
      { pos: [38, 28, 32], target: [20, 0, 8] },
      { pos: [-38, 28, 32], target: [-20, 0, 8] },
    ];
    spotConfigs.forEach(({ pos, target }) => {
      const spot = new THREE.SpotLight(
        0xfff7e6,
        this.isNight ? 190 : 35,
        145,
        Math.PI / 2.7,
        0.68,
        1.25
      );
      spot.position.set(...pos);
      spot.target.position.set(...target);
      this.scene.add(spot, spot.target);
      this.pitchSpots.push(spot);
    });

    const pitchBounce = new THREE.PointLight(0x5ea370, 22, 130, 1.5);
    pitchBounce.position.set(0, 6, 0);
    this.scene.add(pitchBounce);

    // 7. Procedural Oval Stadium Geometry (Phase 1)
    this.stadium = buildStadiumGeometry({
      stadiumName: options.stadiumName,
      ribbonText: options.ribbonText,
      homeCode: options.homeCode,
      awayCode: options.awayCode,
    });
    this.scene.add(this.stadium.group);

    // 8. InstancedMesh 5,000+ Seats + Fast Dual Raycaster (Phase 2)
    this.seatManager = new StadiumSeatManager(
      options.seats,
      options.soldSeatIds,
      options.selectedSeatIds
    );
    this.seatManager.updateSoldAndSelected(
      options.soldSeatIds,
      options.selectedSeatIds,
      options.activeSeatId
    );
    this.scene.add(this.seatManager.group);

    // 9. Pointer Interaction Listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointerleave', this.handlePointerLeave);

    // 10. Responsive Resize Observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // 11. Start Render Loop
    this.animate();
  }

  public getSeatCount(): number {
    return this.seatManager.getSeatCount();
  }

  public getMode(): InteractionMode {
    return this.mode;
  }

  public setNightMode(isNight: boolean): void {
    this.isNight = isNight;
  }

  public syncSeatStates(
    soldSeatIds: Set<string>,
    selectedSeatIds: Set<string>,
    activeSeatId: string | null
  ): void {
    this.seatManager.updateSoldAndSelected(soldSeatIds, selectedSeatIds, activeSeatId);
    if (this.mode === 'overview' && this.hoveredSectionId) {
      this.emitHoveredSectionOverlay(this.hoveredSectionId);
    }
  }

  public enterOverview(): void {
    this.cameraMachine.goToOverview();
  }

  public enterSection(sectionId: string): void {
    this.cameraMachine.goToSection(sectionId);
  }

  public enterSeatPov(seat: Seat): void {
    this.cameraMachine.goToSeatPov(seat);
  }

  public goBack(): void {
    this.cameraMachine.goBack();
  }

  public resetCamera(): void {
    this.cameraMachine.resetCurrentView();
  }

  public zoomBy(factor: number): void {
    this.cameraMachine.zoomBy(factor);
  }

  private updatePointerNdc(e: PointerEvent): { localX: number; localY: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    this.pointerNdc.x = (localX / rect.width) * 2 - 1;
    this.pointerNdc.y = -(localY / rect.height) * 2 + 1;
    return { localX, localY };
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    this.projVec.copy(worldPos).project(this.camera);
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * w,
      y: (-this.projVec.y * 0.5 + 0.5) * h,
    };
  }

  private emitHoveredSectionOverlay(sectionId: string | null): void {
    if (!sectionId) {
      this.onHoverSection?.(null);
      return;
    }
    const summary = this.seatManager.getSectionSummary(sectionId);
    if (!summary) {
      this.onHoverSection?.(null);
      return;
    }
    const screen = this.projectToScreen(summary.center3D);
    this.onHoverSection?.({
      ...summary,
      screenX: screen.x,
      screenY: screen.y,
    });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.isPointerDown = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraMachine.cancelOrbitFlightOnDrag();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode === 'seat_pov' || this.cameraMachine.isFlying()) return;

    if (this.isPointerDown) {
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved > 5) return;
    }

    const { localX, localY } = this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const dom = this.renderer.domElement;

    if (this.mode === 'overview') {
      const secId = this.seatManager.raycastSection(this.raycaster);
      const changed = this.seatManager.setHoveredSection(secId);
      this.hoveredSectionId = secId;
      dom.style.cursor = secId ? 'pointer' : 'grab';
      if (changed || secId) {
        this.emitHoveredSectionOverlay(secId);
      }
    } else if (this.mode === 'section') {
      const hit = this.seatManager.raycastActiveSectionSeat(this.raycaster);
      if (!hit) {
        this.seatManager.setHoveredSeatIndex(-1);
        if (this.hoveredSeatId !== null) {
          this.hoveredSeatId = null;
          this.onHoverSeat?.(null, null);
        }
        dom.style.cursor = 'grab';
        return;
      }

      if (hit.isSold) {
        this.seatManager.setHoveredSeatIndex(-1);
        if (this.hoveredSeatId !== null) {
          this.hoveredSeatId = null;
          this.onHoverSeat?.(null, null);
        }
        dom.style.cursor = 'not-allowed';
        return;
      }

      this.seatManager.setHoveredSeatIndex(hit.seatIndex);
      this.hoveredSeatId = hit.seat.id;
      dom.style.cursor = 'pointer';
      this.onHoverSeat?.(hit.seat, { x: localX, y: localY });
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasDown = this.isPointerDown;
    this.isPointerDown = false;
    if (!wasDown || this.mode === 'seat_pov' || this.cameraMachine.isFlying()) return;

    const dragDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dragDist >= 6) return;

    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.mode === 'overview') {
      const secId = this.seatManager.raycastSection(this.raycaster);
      if (secId) {
        this.enterSection(secId);
      }
    } else if (this.mode === 'section') {
      const hit = this.seatManager.raycastActiveSectionSeat(this.raycaster);
      if (hit && !hit.isSold) {
        // Phase 3: Clicking a seat smoothly flies straight into SEAT_POV!
        this.onSelectSeat?.(hit.seat);
        this.enterSeatPov(hit.seat);
      }
    }
  };

  private handlePointerLeave = (): void => {
    this.isPointerDown = false;
    if (this.mode === 'overview' && this.hoveredSectionId) {
      this.hoveredSectionId = null;
      this.seatManager.setHoveredSection(null);
      this.onHoverSection?.(null);
    }
    if (this.mode === 'section' && this.hoveredSeatId) {
      this.hoveredSeatId = null;
      this.seatManager.setHoveredSeatIndex(-1);
      this.onHoverSeat?.(null, null);
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 500;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    this.cameraMachine.update(dt);

    if (this.mode === 'overview' && this.hoveredSectionId) {
      this.emitHoveredSectionOverlay(this.hoveredSectionId);
    }

    // Smooth Night / Day atmosphere interpolation
    this.targetBgColor.copy(this.isNight ? this.nightColor : this.dayColor);
    (this.scene.background as THREE.Color).lerp(this.targetBgColor, 0.08);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(this.targetBgColor, 0.08);
      this.scene.fog.density = THREE.MathUtils.lerp(
        this.scene.fog.density,
        this.isNight ? 0.0028 : 0.0012,
        0.08
      );
    }

    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.ambientLight.intensity,
      this.isNight ? 0.24 : 0.68,
      0.08
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      this.isNight ? 0.62 : 1.0,
      0.08
    );
    this.keyDirLight.intensity = THREE.MathUtils.lerp(
      this.keyDirLight.intensity,
      this.isNight ? 1.55 : 2.15,
      0.08
    );
    this.bloomPass.strength = THREE.MathUtils.lerp(
      this.bloomPass.strength,
      this.isNight ? 0.34 : 0.08,
      0.08
    );
    const targetSpotIntensity = this.isNight ? 190 : 25;
    for (const spot of this.pitchSpots) {
      spot.intensity = THREE.MathUtils.lerp(spot.intensity, targetSpotIntensity, 0.08);
    }
    this.stadium.floodlightMat.emissiveIntensity = THREE.MathUtils.lerp(
      this.stadium.floodlightMat.emissiveIntensity,
      this.isNight ? 2.35 : 0.65,
      0.08
    );
    this.stadium.bollardBulbMat.color.setRGB(
      this.isNight ? 1.85 : 0.6,
      this.isNight ? 1.38 : 0.55,
      this.isNight ? 0.68 : 0.45
    );
    this.stadium.facadeGlowMat.opacity = this.isNight ? 0.68 : 0.15;

    // Animated LED ribbons
    this.stadium.ledRibbonTexture.offset.x = (this.stadium.ledRibbonTexture.offset.x + dt * 0.025) % 1;
    this.stadium.perimeterAdTexture.offset.x = (this.stadium.perimeterAdTexture.offset.x + dt * 0.03) % 1;

    // Delicate corner flag breeze
    this.stadium.cornerFlagMeshes.forEach((flag, idx) => {
      flag.rotation.z = Math.sin(elapsed * 3.8 + idx * 1.4) * 0.08;
    });

    this.composer.render();

    if (this.onFpsUpdate) {
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.5) {
        this.onFpsUpdate(Math.round(this.fpsFrames / this.fpsAccum));
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);

    this.cameraMachine.dispose();
    this.controls.dispose();
    this.seatManager.dispose();
    this.stadium.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.container.contains(dom)) {
      this.container.removeChild(dom);
    }
  }
}
