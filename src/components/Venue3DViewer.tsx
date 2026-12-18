import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Compass,
  Eye,
  Lightbulb,
  Maximize2,
  Moon,
  RotateCcw,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EventItem, Seat } from '../types';
import { formatEventPrice } from '../data/venues';
import { HoveredSectionOverlay, StadiumEngine } from '../three/stadiumEngine';
import { InteractionMode, SectionSummary } from '../three/seatInstancing';
import { FirstPersonAngles } from '../three/cameraStateMachine';

interface Venue3DViewerProps {
  event: EventItem;
  activeSeat: Seat;
  allSeats: Seat[];
  soldSeatIds?: Set<string>;
  selectedSeats?: Seat[];
  onSwitchSeat?: (seat: Seat) => void;
}

/**
 * Build a properly oriented, un-mirrored concave IMAX screen geometry facing +Z toward the audience.
 */
function createCurvedCinemaScreenGeometry(
  width: number,
  height: number,
  curveDepth: number,
  segsX = 36
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ix = 0; ix <= segsX; ix++) {
    const u = ix / segsX; // 0 (left) -> 1 (right)
    const norm = u * 2 - 1; // -1 -> +1
    const x = norm * (width * 0.5);
    // Concave wrap: edges curve gently forward (+Z) toward the audience, center sits at z = 0
    const z = curveDepth * (norm * norm);

    // Bottom vertex (v = 0)
    positions.push(x, -height * 0.5, z);
    uvs.push(u, 0);

    // Top vertex (v = 1)
    positions.push(x, height * 0.5, z);
    uvs.push(u, 1);

    if (ix < segsX) {
      const a = ix * 2;
      const b = (ix + 1) * 2;
      const c = (ix + 1) * 2 + 1;
      const d = ix * 2 + 1;
      // Front face points toward +Z (audience)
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

function drawCinemaFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  title: string,
  isImax: boolean
) {
  // Rich high-contrast theatrical sky backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (isImax) {
    grad.addColorStop(0, '#04091a');
    grad.addColorStop(0.42, '#0d224f');
    grad.addColorStop(0.76, '#1e3a6d');
    grad.addColorStop(1, '#050814');
  } else {
    grad.addColorStop(0, '#120a05');
    grad.addColorStop(0.45, '#52220d');
    grad.addColorStop(0.75, '#a84a18');
    grad.addColorStop(1, '#120c08');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Atmospheric volumetric celestial glow / eclipse
  const cx = w * 0.5 + Math.sin(t * 0.25) * 48;
  const cy = h * 0.44 + Math.cos(t * 0.18) * 10;
  const outerR = h * 0.46;
  const rad = ctx.createRadialGradient(cx, cy, 18, cx, cy, outerR);
  if (isImax) {
    rad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
    rad.addColorStop(0.22, 'rgba(96, 165, 250, 0.72)');
    rad.addColorStop(0.55, 'rgba(37, 99, 235, 0.22)');
    rad.addColorStop(1, 'rgba(4, 9, 26, 0)');
  } else {
    rad.addColorStop(0, 'rgba(255, 247, 214, 0.96)');
    rad.addColorStop(0.24, 'rgba(251, 191, 36, 0.76)');
    rad.addColorStop(0.58, 'rgba(217, 119, 6, 0.24)');
    rad.addColorStop(1, 'rgba(18, 10, 5, 0)');
  }
  ctx.fillStyle = rad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle horizontal anamorphic cinema lens flare
  const flare = ctx.createLinearGradient(cx - 280, cy, cx + 280, cy);
  flare.addColorStop(0, 'rgba(255,255,255,0)');
  flare.addColorStop(0.5, isImax ? 'rgba(147, 197, 253, 0.42)' : 'rgba(253, 224, 71, 0.42)');
  flare.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = flare;
  ctx.fillRect(cx - 280, cy - 3, 560, 6);

  // Subtle twinkling stars
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 42; i++) {
    const sx = (i * 113 + t * (6 + (i % 4) * 2)) % w;
    const sy = 44 + ((i * 67) % (h * 0.56));
    const r = (i % 3 === 0 ? 1.8 : 1.1);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dramatic silhouetted horizon & landscape ridges
  ctx.fillStyle = isImax ? '#060a14' : '#140c08';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.74);
  ctx.quadraticCurveTo(w * 0.18, h * 0.65, w * 0.36, h * 0.73);
  ctx.quadraticCurveTo(w * 0.55, h * 0.8, w * 0.74, h * 0.66);
  ctx.quadraticCurveTo(w * 0.88, h * 0.62, w, h * 0.71);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Widescreen letterbox bars
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 42, w, 42);

  // Crisp movie title typography
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), w / 2, h * 0.52);
  ctx.restore();

  ctx.fillStyle = isImax ? '#7dd3fc' : '#fde047';
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    isImax
      ? 'IMAX WITH LASER 3D  •  CURVED SCREEN REAL-TIME SEAT VIEW'
      : 'DOLBY ATMOS 4K LASER  •  REAL-TIME AUDITORIUM SEAT VIEW',
    w / 2,
    h - 20
  );
}

const StadiumInteractiveViewer: React.FC<{
  event: EventItem;
  activeSeat: Seat;
  allSeats: Seat[];
  soldSeatIds: Set<string>;
  selectedSeats: Seat[];
  onSwitchSeat?: (seat: Seat) => void;
}> = ({ event, activeSeat, allSeats, soldSeatIds, selectedSeats, onSwitchSeat }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StadiumEngine | null>(null);
  const onSwitchSeatRef = useRef(onSwitchSeat);
  onSwitchSeatRef.current = onSwitchSeat;

  // Distinguish external clicks (from 2D SeatMapPanel) vs internal clicks (from 3D canvas)
  const internalSeatClickRef = useRef<string | null>(null);
  const initialSeatIdRef = useRef<string>(activeSeat.id);

  const [isNight, setIsNight] = useState<boolean>(event.matchInfo?.defaultTimeOfDay !== 'day');
  const [mode, setMode] = useState<InteractionMode>('overview');
  const [activeSection, setActiveSection] = useState<SectionSummary | null>(null);
  const [povSeat, setPovSeat] = useState<Seat | null>(null);
  const [hoveredSection, setHoveredSection] = useState<HoveredSectionOverlay | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<{
    seat: Seat;
    x: number;
    y: number;
  } | null>(null);
  const [fpAngles, setFpAngles] = useState<FirstPersonAngles>({ yawDeg: 0, pitchDeg: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fps, setFps] = useState<number>(60);
  const [seatCount, setSeatCount] = useState<number>(allSeats.length);

  useEffect(() => {
    setIsNight(event.matchInfo?.defaultTimeOfDay !== 'day');
    setMode('overview');
    setActiveSection(null);
    setPovSeat(null);
    setHoveredSection(null);
    setHoveredSeat(null);
    setFpAngles({ yawDeg: 0, pitchDeg: 0 });
    initialSeatIdRef.current = activeSeat.id;
  }, [event.id]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const selectedIdSet = new Set(selectedSeats.map((s) => s.id));
    const engine = new StadiumEngine({
      container,
      stadiumName: event.stadiumSignName || event.venueName,
      ribbonText:
        event.ribbonTicker ||
        `${event.venueName.toUpperCase()}  •  ${event.matchInfo?.competition || 'LIVE MATCHDAY'}  •  `,
      homeCode: event.matchInfo?.homeCode || 'HOME',
      awayCode: event.matchInfo?.awayCode || 'AWAY',
      seats: allSeats,
      soldSeatIds,
      selectedSeatIds: selectedIdSet,
      activeSeatId: activeSeat.id,
      initialNightMode: event.matchInfo?.defaultTimeOfDay !== 'day',
      onFpsUpdate: setFps,
      onModeChange: (nextMode, secSummary, seat) => {
        setMode(nextMode);
        setActiveSection(secSummary);
        setPovSeat(nextMode === 'seat_pov' ? seat : null);
      },
      onHoverSection: (overlay) => {
        setHoveredSection(overlay);
      },
      onHoverSeat: (seat, screenPos) => {
        if (seat && screenPos) {
          setHoveredSeat({ seat, x: screenPos.x, y: screenPos.y });
        } else {
          setHoveredSeat(null);
        }
      },
      onSelectSeat: (seat) => {
        internalSeatClickRef.current = seat.id;
        onSwitchSeatRef.current?.(seat);
      },
      onFirstPersonAngleChange: (angles) => {
        setFpAngles(angles);
      },
    });
    engineRef.current = engine;
    setSeatCount(engine.getSeatCount());

    // Keyboard Escape navigates smoothly back: SEAT_POV -> SECTION -> OVERVIEW
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        engine.goBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      engine.dispose();
      engineRef.current = null;
    };
  }, [event.id]);

  // If user clicks a seat from the 2D SeatMapPanel, smoothly fly into SEAT_POV for that seat!
  useEffect(() => {
    if (activeSeat.id === initialSeatIdRef.current) {
      return;
    }
    initialSeatIdRef.current = '';
    if (internalSeatClickRef.current === activeSeat.id) {
      internalSeatClickRef.current = null;
      return;
    }
    engineRef.current?.enterSeatPov(activeSeat);
  }, [activeSeat.id]);

  // Sync sold/selected/active seat states cleanly without rebuilding WebGL scene
  useEffect(() => {
    const selectedIdSet = new Set(selectedSeats.map((s) => s.id));
    engineRef.current?.syncSeatStates(soldSeatIds, selectedIdSet, activeSeat.id);
  }, [soldSeatIds, selectedSeats, activeSeat.id]);

  useEffect(() => {
    engineRef.current?.setNightMode(isNight);
  }, [isNight]);

  const displayedSection = mode === 'overview' ? hoveredSection : activeSection;
  const currentSeat = povSeat ?? (activeSeat.sectorId === activeSection?.sectionId ? activeSeat : null);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-700/80 bg-[#070a0f] shadow-2xl ${
        isFullscreen ? 'fixed inset-4 z-50' : 'h-[480px] sm:h-[560px] w-full'
      }`}
    >
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Projected 3D Sector Badge in Overview Mode */}
      {mode === 'overview' && hoveredSection && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{
            left: `${hoveredSection.screenX}px`,
            top: `${hoveredSection.screenY}px`,
          }}
        >
          <div className="flex items-center gap-1.5 rounded-lg border border-teal-300/60 bg-[#071115]/90 px-2.5 py-1 shadow-[0_0_20px_rgba(94,234,212,0.35)] backdrop-blur-md">
            <span className="text-xs font-black tracking-tight text-teal-200 tabular-nums">
              {hoveredSection.sectionNumber}
            </span>
            <span className="text-[10px] font-semibold text-teal-300/90">
              • {hoveredSection.availableSeats} avail
            </span>
          </div>
        </div>
      )}

      {/* Floating Seat Hover Tooltip in Section Mode */}
      {mode === 'section' && hoveredSeat && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[125%]"
          style={{
            left: `${hoveredSeat.x}px`,
            top: `${hoveredSeat.y}px`,
          }}
        >
          <div className="rounded-lg border border-amber-200/50 bg-[#090d12]/95 px-2.5 py-1.5 text-[11px] shadow-xl backdrop-blur-md">
            <div className="font-extrabold text-amber-100">
              ROW {hoveredSeat.seat.rowLabel} • SEAT {hoveredSeat.seat.seatNumber}
            </div>
            <div className="text-[10px] text-emerald-300">
              {formatEventPrice(hoveredSeat.seat.price, event.currency)} • Click for Seat View
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay: Stadium Identity, Stage Pill & Quick Navigation */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#080c12]/80 px-3.5 py-2 backdrop-blur-md">
          <span className="flex h-2 w-2 rounded-full bg-teal-300 shadow-[0_0_10px_#5eead4]" />
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold tracking-widest text-white uppercase">
              <span>{event.stadiumSignName || event.venueName}</span>
              <span className="rounded bg-teal-400/15 px-1.5 py-0.5 text-[10px] font-bold tracking-normal text-teal-200">
                {mode === 'overview'
                  ? 'Overview'
                  : mode === 'section'
                  ? `Section ${activeSection?.sectionNumber ?? ''}`
                  : `Seat View • Sec ${activeSection?.sectionNumber ?? ''}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {mode === 'seat_pov'
                ? `Drag to look around (${fpAngles.yawDeg}° H / ${fpAngles.pitchDeg}° V) • Scroll to zoom`
                : `${seatCount.toLocaleString('en-US')} InstancedMesh Seats • ${fps} FPS`}
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {mode !== 'overview' && (
            <button
              type="button"
              onClick={() => engineRef.current?.goBack()}
              className="flex items-center gap-1.5 rounded-xl border border-teal-400/35 bg-[#080c12]/85 px-3 py-2 text-xs font-bold text-teal-200 backdrop-blur-md transition hover:bg-teal-500/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{mode === 'seat_pov' ? 'Back to Section' : 'Stadium View'}</span>
            </button>
          )}

          {mode === 'seat_pov' && (
            <button
              type="button"
              onClick={() => engineRef.current?.enterOverview()}
              className="hidden sm:flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080c12]/85 px-3 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:bg-slate-800"
            >
              <span>Stadium View</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsNight((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080c12]/80 px-3 py-2 text-xs font-semibold text-slate-100 backdrop-blur-md transition hover:bg-slate-800"
            title="Ubah Pencahayaan"
          >
            {isNight ? (
              <>
                <Moon className="h-3.5 w-3.5 text-amber-300" />
                <span>Malam</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Siang</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="rounded-xl border border-white/10 bg-[#080c12]/80 p-2 text-slate-200 backdrop-blur-md transition hover:bg-slate-800"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Perbesar Viewport 3D'}
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Interactive Info Bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/10 bg-[#080c12]/85 px-3.5 py-2.5 backdrop-blur-md">
          {displayedSection ? (
            <>
              <span className="text-2xl font-black tracking-tight text-white tabular-nums leading-none">
                {displayedSection.sectionNumber}
              </span>
              <div className="h-7 w-px bg-white/15" />
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-200 uppercase">
                  {mode === 'seat_pov' && currentSeat
                    ? `ROW ${currentSeat.rowLabel} • SEAT ${currentSeat.seatNumber}`
                    : displayedSection.fullLabel}
                </p>
                <p className="text-[11px] text-teal-300">
                  {mode === 'seat_pov' && currentSeat
                    ? `${displayedSection.fullLabel} • View ${currentSeat.metrics.viewScore}/10`
                    : `${displayedSection.availableSeats} Seats Available • From ${formatEventPrice(
                        displayedSection.minPrice,
                        event.currency
                      )}`}
                </p>
              </div>
            </>
          ) : (
            <div>
              <p className="text-[11px] font-bold tracking-wider text-slate-200 uppercase">
                Hover a Section
              </p>
              <p className="text-[11px] text-slate-400">
                Klik sektor lalu klik kursi untuk masuk Seat POV 3D
              </p>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {mode === 'section' && currentSeat && (
            <button
              type="button"
              onClick={() => engineRef.current?.enterSeatPov(currentSeat)}
              className="flex items-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/25"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Switch to Seat View</span>
            </button>
          )}

          {mode === 'seat_pov' && activeSection && (
            <button
              type="button"
              onClick={() => engineRef.current?.enterSection(activeSection.sectionId)}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080c12]/85 px-3 py-2 text-xs font-bold text-slate-200 backdrop-blur-md transition hover:bg-slate-800"
            >
              <span>Switch to Section View</span>
            </button>
          )}

          {mode === 'section' && (
            <div className="hidden xl:flex items-center gap-3 rounded-xl border border-white/10 bg-[#080c12]/85 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#6df5ca] shadow-[0_0_6px_#6df5ca]" />
                Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#1c2730] ring-1 ring-slate-600" />
                Sold
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#ffec8b] shadow-[0_0_8px_#fde047]" />
                Selected
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#080c12]/85 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => engineRef.current?.zoomBy(1.14)}
              className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.zoomBy(0.86)}
              className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <button
              type="button"
              onClick={() => engineRef.current?.resetCamera()}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-teal-300 hover:bg-teal-500/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Venue3DViewer: React.FC<Venue3DViewerProps> = ({
  event,
  activeSeat,
  allSeats,
  soldSeatIds,
  selectedSeats,
  onSwitchSeat,
}) => {
  if (event.venueType === 'stadium') {
    return (
      <StadiumInteractiveViewer
        event={event}
        activeSeat={activeSeat}
        allSeats={allSeats}
        soldSeatIds={soldSeatIds ?? new Set()}
        selectedSeats={selectedSeats ?? []}
        onSwitchSeat={onSwitchSeat}
      />
    );
  }

  return <Cinema3DViewer event={event} activeSeat={activeSeat} allSeats={allSeats} />;
};

const Cinema3DViewer: React.FC<Venue3DViewerProps> = ({
  event,
  activeSeat,
  allSeats,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fov, setFov] = useState<number>(62);
  const [isDimMode, setIsDimMode] = useState<boolean>(true);
  const [yawOffset, setYawOffset] = useState<number>(0);
  const [pitchOffset, setPitchOffset] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const targetPosRef = useRef(
    new THREE.Vector3(activeSeat.position3D.x, activeSeat.position3D.y, activeSeat.position3D.z)
  );
  const targetLookRef = useRef(
    new THREE.Vector3(activeSeat.lookAt3D.x, activeSeat.lookAt3D.y, activeSeat.lookAt3D.z)
  );
  const currentPosRef = useRef(
    new THREE.Vector3(activeSeat.position3D.x, activeSeat.position3D.y, activeSeat.position3D.z)
  );
  const currentBaseLookRef = useRef(
    new THREE.Vector3(activeSeat.lookAt3D.x, activeSeat.lookAt3D.y, activeSeat.lookAt3D.z)
  );
  const targetLookOffsetsRef = useRef({ yaw: 0, pitch: 0 });
  const currentLookOffsetsRef = useRef({ yaw: 0, pitch: 0 });
  const fovRef = useRef<number>(62);
  const dimModeRef = useRef<boolean>(isDimMode);
  const isDraggingRef = useRef<boolean>(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    setIsDimMode(true);
    setYawOffset(0);
    setPitchOffset(0);
    targetLookOffsetsRef.current = { yaw: 0, pitch: 0 };
    currentLookOffsetsRef.current = { yaw: 0, pitch: 0 };
    currentPosRef.current.set(
      activeSeat.position3D.x,
      activeSeat.position3D.y,
      activeSeat.position3D.z
    );
    currentBaseLookRef.current.set(
      activeSeat.lookAt3D.x,
      activeSeat.lookAt3D.y,
      activeSeat.lookAt3D.z
    );
  }, [event.id]);

  useEffect(() => {
    targetPosRef.current.set(
      activeSeat.position3D.x,
      activeSeat.position3D.y,
      activeSeat.position3D.z
    );
    targetLookRef.current.set(
      activeSeat.lookAt3D.x,
      activeSeat.lookAt3D.y,
      activeSeat.lookAt3D.z
    );
    setYawOffset(0);
    setPitchOffset(0);
    targetLookOffsetsRef.current = { yaw: 0, pitch: 0 };
  }, [activeSeat.id]);

  useEffect(() => {
    fovRef.current = fov;
  }, [fov]);

  useEffect(() => {
    dimModeRef.current = isDimMode;
  }, [isDimMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    const isImax = event.cinemaInfo?.screenType === 'imax';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060b);
    scene.fog = new THREE.FogExp2(0x04060b, 0.012);

    const camera = new THREE.PerspectiveCamera(fovRef.current, width / height, 0.18, 120);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xb8c7dc, dimModeRef.current ? 0.34 : 1.0);
    scene.add(ambientLight);

    const mainDirLight = new THREE.DirectionalLight(0xfff7ed, dimModeRef.current ? 0.2 : 0.85);
    mainDirLight.position.set(0, 15, 6);
    scene.add(mainDirLight);

    const houseLights: THREE.PointLight[] = [];
    [
      [-12, 8.2, -2],
      [12, 8.2, -2],
      [-12, 9.6, 8],
      [12, 9.6, 8],
    ].forEach(([lx, ly, lz]) => {
      const pl = new THREE.PointLight(
        isImax ? 0x60a5fa : 0xfbbf24,
        dimModeRef.current ? 4.5 : 38,
        24,
        1.5
      );
      pl.position.set(lx, ly, lz);
      scene.add(pl);
      houseLights.push(pl);
    });

    // Complete 6-sided Dark Acoustic Auditorium Enclosure
    const roomW = 30;
    const roomD = 34;
    const roomH = 16.5;
    const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x0d121c, roughness: 0.92 }));
    const wallMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0b111c, roughness: 0.88, metalness: 0.08 })
    );
    const acousticPanelMat = track(
      new THREE.MeshStandardMaterial({ color: 0x131c2b, roughness: 0.82 })
    );

    const floorGeo = track(new THREE.PlaneGeometry(roomW, roomD));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 2);
    scene.add(floor);

    const ceil = new THREE.Mesh(floorGeo, wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, roomH, 2);
    scene.add(ceil);

    const sideWallGeo = track(new THREE.PlaneGeometry(roomD, roomH));
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-roomW / 2, roomH / 2, 2);
    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(roomW / 2, roomH / 2, 2);
    scene.add(leftWall, rightWall);

    // Front wall behind screen & rear projector booth wall
    const endWallGeo = track(new THREE.PlaneGeometry(roomW, roomH));
    const frontWall = new THREE.Mesh(endWallGeo, wallMat);
    frontWall.position.set(0, roomH / 2, -14.2);
    const backWall = new THREE.Mesh(endWallGeo, wallMat);
    backWall.rotation.y = Math.PI;
    backWall.position.set(0, roomH / 2, 18.5);
    scene.add(frontWall, backWall);

    // Projector booth window on upper back wall
    const boothGlassGeo = track(new THREE.PlaneGeometry(2.8, 0.85));
    const boothGlassMat = track(
      new THREE.MeshBasicMaterial({ color: isImax ? 0xbae6fd : 0xfef3c7 })
    );
    const boothGlass = new THREE.Mesh(boothGlassGeo, boothGlassMat);
    boothGlass.rotation.y = Math.PI;
    boothGlass.position.set(0, 12.6, 18.42);
    scene.add(boothGlass);

    // Acoustic wall ribs + sleek architectural LED sconce strips
    const ribGeo = track(new THREE.BoxGeometry(0.32, 11.5, 2.2));
    const stripMat = track(
      new THREE.MeshBasicMaterial({ color: isImax ? 0x38bdf8 : 0xf59e0b })
    );
    const stripGeo = track(new THREE.BoxGeometry(0.08, 7.6, 0.12));
    [-10, -4.5, 1, 6.5, 12].forEach((sz) => {
      const rL = new THREE.Mesh(ribGeo, acousticPanelMat);
      rL.position.set(-roomW / 2 + 0.16, 7.2, sz);
      const rR = new THREE.Mesh(ribGeo, acousticPanelMat);
      rR.position.set(roomW / 2 - 0.16, 7.2, sz);

      const sL = new THREE.Mesh(stripGeo, stripMat);
      sL.position.set(-roomW / 2 + 0.34, 7.2, sz);
      const sR = new THREE.Mesh(stripGeo, stripMat);
      sR.position.set(roomW / 2 - 0.34, 7.2, sz);
      scene.add(rL, rR, sL, sR);
    });

    // Properly Oriented Curved IMAX Screen / Crisp Flat Dolby Screen (Zero Clipping, Zero Mirroring!)
    const cinemaCanvas = document.createElement('canvas');
    cinemaCanvas.width = 1280;
    cinemaCanvas.height = 680;
    const cinemaCtx = cinemaCanvas.getContext('2d');
    if (cinemaCtx) {
      drawCinemaFrame(cinemaCtx, 1280, 680, 0, event.title, isImax);
    }
    const cinemaTex = track(new THREE.CanvasTexture(cinemaCanvas));
    cinemaTex.colorSpace = THREE.SRGBColorSpace;
    cinemaTex.anisotropy = 8;

    const screenW = isImax ? 22.4 : 17.2;
    const screenH = isImax ? 11.8 : 8.8;
    const screenZ = isImax ? -12.6 : -11.4;
    const screenY = isImax ? 7.2 : 5.6;
    const curveDepth = isImax ? 1.55 : 0;

    // Curved velvet masking bezel positioned cleanly 0.25m behind the screen
    const bezelGeo = track(
      curveDepth > 0
        ? createCurvedCinemaScreenGeometry(screenW + 1.4, screenH + 1.2, curveDepth, 36)
        : new THREE.PlaneGeometry(screenW + 1.4, screenH + 1.2)
    );
    const bezelMat = track(new THREE.MeshStandardMaterial({ color: 0x020408, roughness: 0.95 }));
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.set(0, screenY, screenZ - 0.25);
    scene.add(bezelMesh);

    // Main illuminated screen surface cleanly in front of bezel
    const screenGeo = track(
      curveDepth > 0
        ? createCurvedCinemaScreenGeometry(screenW, screenH, curveDepth, 36)
        : new THREE.PlaneGeometry(screenW, screenH)
    );
    const screenMat = track(new THREE.MeshBasicMaterial({ map: cinemaTex }));
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, screenY, screenZ);
    scene.add(screenMesh);

    // Stage apron deck below the cinema screen
    const apronGeo = track(new THREE.BoxGeometry(roomW, 0.75, 4.4));
    const apronMesh = new THREE.Mesh(apronGeo, acousticPanelMat);
    apronMesh.position.set(0, 0.375, screenZ + 1.4);
    scene.add(apronMesh);

    // Soft screen bounce illumination onto front rows
    const screenGlowLight = new THREE.PointLight(
      isImax ? 0x60a5fa : 0xfbbf24,
      28,
      36,
      1.35
    );
    screenGlowLight.position.set(0, screenY, screenZ + 4.8);
    scene.add(screenGlowLight);

    // Properly aimed subtle overhead projector beam (tip at rear booth, widening toward screen)
    const beamLen = 28;
    const beamGeo = track(new THREE.ConeGeometry(5.6, beamLen, 24, 1, true));
    // Shift so tip sits at origin and wide base extends along +Z (which Mesh.lookAt points toward screen)
    beamGeo.translate(0, -beamLen / 2, 0);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = track(
      new THREE.MeshBasicMaterial({
        color: isImax ? 0x93c5fd : 0xfde68a,
        transparent: true,
        opacity: 0.022,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 12.6, 18.2);
    beamMesh.lookAt(0, screenY + 0.5, screenZ);
    scene.add(beamMesh);

    // Properly Proportioned Stepped Auditorium Risers & Plush 3D Cinema Chairs ON TOP of risers!
    const riserMat = track(new THREE.MeshStandardMaterial({ color: 0x161d2b, roughness: 0.92 }));
    const aisleLedMat = track(
      new THREE.MeshBasicMaterial({ color: isImax ? 0x38bdf8 : 0xfbbf24 })
    );

    const rowMap = new Map<number, { eyeY: number; z: number }>();
    allSeats.forEach((s) => {
      if (!rowMap.has(s.mapRow)) {
        rowMap.set(s.mapRow, { eyeY: s.position3D.y, z: s.position3D.z });
      }
    });

    rowMap.forEach(({ eyeY, z }) => {
      // Spectator eye height above their row's floor is ~1.12m (so floor sits cleanly below seat cushions!)
      const floorY = Math.max(0.18, eyeY - 1.12);
      const riserGeo = track(new THREE.BoxGeometry(25.5, floorY, 1.75));
      const riser = new THREE.Mesh(riserGeo, riserMat);
      riser.position.set(0, floorY * 0.5, z);
      scene.add(riser);

      // Sleek glowing center-aisle & side-aisle step strips flush on front edge of each riser
      const stepLedGeo = track(new THREE.BoxGeometry(0.55, 0.04, 0.06));
      const ledCenter = new THREE.Mesh(stepLedGeo, aisleLedMat);
      ledCenter.position.set(0, floorY - 0.03, z - 0.875);
      scene.add(ledCenter);
    });

    // Sculpted Plush Velvet Cinema Seats (seat cushion + high backrest + headrest bolster + armrests)
    const chairCushionGeo = track(new THREE.BoxGeometry(0.74, 0.16, 0.52));
    const chairBackGeo = track(new THREE.BoxGeometry(0.74, 0.74, 0.14));
    const chairHeadrestGeo = track(new THREE.BoxGeometry(0.68, 0.18, 0.17));
    const armrestGeo = track(new THREE.BoxGeometry(0.1, 0.14, 0.52));
    const legGeo = track(new THREE.BoxGeometry(0.54, 0.34, 0.34));

    const regularVelvetMat = track(
      new THREE.MeshStandardMaterial({ color: 0x8f1d2c, roughness: 0.78, metalness: 0.05 })
    );
    const vipLeatherMat = track(
      new THREE.MeshStandardMaterial({ color: 0x9a5b13, roughness: 0.48, metalness: 0.12 })
    );
    const armrestMat = track(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.2 })
    );

    allSeats.forEach((s) => {
      const floorY = Math.max(0.18, s.position3D.y - 1.12);
      const mat = s.tierId === 'vvip' || s.tierId === 'vip' ? vipLeatherMat : regularVelvetMat;
      const sx = s.position3D.x;
      const sz = s.position3D.z;

      const leg = new THREE.Mesh(legGeo, armrestMat);
      leg.position.set(sx, floorY + 0.17, sz + 0.06);

      const cushion = new THREE.Mesh(chairCushionGeo, mat);
      cushion.position.set(sx, floorY + 0.38, sz + 0.02);

      const back = new THREE.Mesh(chairBackGeo, mat);
      back.rotation.x = 0.14; // gently reclined backward
      back.position.set(sx, floorY + 0.72, sz + 0.28);

      const headrest = new THREE.Mesh(chairHeadrestGeo, mat);
      headrest.position.set(sx, floorY + 1.06, sz + 0.33);

      const armL = new THREE.Mesh(armrestGeo, armrestMat);
      armL.position.set(sx - 0.39, floorY + 0.54, sz + 0.04);
      const armR = new THREE.Mesh(armrestGeo, armrestMat);
      armR.position.set(sx + 0.39, floorY + 0.54, sz + 0.04);

      scene.add(leg, cushion, back, headrest, armL, armR);
    });

    let animFrameId = 0;
    let lastCanvasDraw = -1;
    const clock = new THREE.Clock();

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const damp = 1 - Math.exp(-10 * dt);

      currentPosRef.current.lerp(targetPosRef.current, damp);
      currentBaseLookRef.current.lerp(targetLookRef.current, damp);
      currentLookOffsetsRef.current.yaw = THREE.MathUtils.lerp(
        currentLookOffsetsRef.current.yaw,
        targetLookOffsetsRef.current.yaw,
        damp
      );
      currentLookOffsetsRef.current.pitch = THREE.MathUtils.lerp(
        currentLookOffsetsRef.current.pitch,
        targetLookOffsetsRef.current.pitch,
        damp
      );

      camera.position.copy(currentPosRef.current);
      if (Math.abs(camera.fov - fovRef.current) > 0.08) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, fovRef.current, damp);
        camera.updateProjectionMatrix();
      }

      const dir = new THREE.Vector3().subVectors(currentBaseLookRef.current, currentPosRef.current);
      const dist = dir.length() || 10;
      const baseYaw = Math.atan2(dir.x, dir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(dir.y / dist, -0.95, 0.95));

      const finalYaw = baseYaw + currentLookOffsetsRef.current.yaw;
      const finalPitch = THREE.MathUtils.clamp(
        basePitch + currentLookOffsetsRef.current.pitch,
        -0.55,
        0.75
      );

      const lookTarget = new THREE.Vector3(
        currentPosRef.current.x + Math.cos(finalPitch) * Math.sin(finalYaw) * dist,
        currentPosRef.current.y + Math.sin(finalPitch) * dist,
        currentPosRef.current.z + Math.cos(finalPitch) * Math.cos(finalYaw) * dist
      );
      camera.lookAt(lookTarget);

      // Smooth dim vs house lights
      const isDim = dimModeRef.current;
      ambientLight.intensity = THREE.MathUtils.lerp(ambientLight.intensity, isDim ? 0.32 : 1.15, 0.08);
      mainDirLight.intensity = THREE.MathUtils.lerp(mainDirLight.intensity, isDim ? 0.18 : 0.9, 0.08);
      houseLights.forEach((hl) => {
        hl.intensity = THREE.MathUtils.lerp(hl.intensity, isDim ? 4.5 : 42, 0.08);
      });
      beamMesh.visible = isDim;
      screenGlowLight.intensity = isDim ? 28 + Math.sin(elapsed * 2.2) * 3.5 : 14;

      // Throttle dynamic movie canvas updates cleanly to ~20fps for crisp 60fps rendering
      if (cinemaCtx && elapsed - lastCanvasDraw >= 0.05) {
        lastCanvasDraw = elapsed;
        drawCinemaFrame(cinemaCtx, 1280, 680, elapsed, event.title, isImax);
        cinemaTex.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      ro.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [event.id]);

  // Constrained smooth first-person head look (prevents clipping into seat headrest)
  const handlePointerDown = (e: React.PointerEvent) => {
    isDraggingRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    const maxYaw = THREE.MathUtils.degToRad(68);
    const nextYaw = THREE.MathUtils.clamp(
      targetLookOffsetsRef.current.yaw + dx * 0.004,
      -maxYaw,
      maxYaw
    );
    const nextPitch = THREE.MathUtils.clamp(
      targetLookOffsetsRef.current.pitch + dy * 0.0035,
      -0.42,
      0.58
    );
    targetLookOffsetsRef.current = { yaw: nextYaw, pitch: nextPitch };
    setYawOffset(Math.round((nextYaw * 180) / Math.PI));
    setPitchOffset(Math.round((nextPitch * 180) / Math.PI));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    isDraggingRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const resetGaze = () => {
    targetLookOffsetsRef.current = { yaw: 0, pitch: 0 };
    setYawOffset(0);
    setPitchOffset(0);
    setFov(62);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950 shadow-2xl ${
        isFullscreen ? 'fixed inset-4 z-50' : 'h-[400px] sm:h-[460px] w-full'
      }`}
    >
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Top Overlay: Live Seat Badge */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 backdrop-blur-md">
          <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                POV Kursi {activeSeat.rowLabel}
                {activeSeat.seatNumber} — {activeSeat.sectorName}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Geser layar untuk menoleh • Jarak {activeSeat.metrics.distanceMeters}m • Skor View{' '}
              <span className="font-bold text-emerald-400">{activeSeat.metrics.viewScore}/10</span>
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsDimMode((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs font-semibold text-slate-100 backdrop-blur-md transition hover:bg-slate-800"
            title="Ubah Pencahayaan Studio"
          >
            {isDimMode ? (
              <>
                <Moon className="h-3.5 w-3.5 text-indigo-400" />
                <span>Film Diputar</span>
              </>
            ) : (
              <>
                <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
                <span>Lampu Nyala</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="rounded-xl border border-white/15 bg-slate-950/80 p-2 text-slate-200 backdrop-blur-md transition hover:bg-slate-800"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Perbesar Viewport 3D'}
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Controls: Zoom & Reset Gaze */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1.5 text-xs text-slate-300 backdrop-blur-md">
          <Compass className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            Arah: {yawOffset === 0 && pitchOffset === 0 ? 'Lurus ke Layar' : `${yawOffset}° H / ${pitchOffset}° V`}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setFov((f) => Math.min(80, f + 8))}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            title="Wide View"
          >
            <ZoomOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Wide</span>
          </button>
          <button
            type="button"
            onClick={() => setFov((f) => Math.max(36, f - 8))}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
            title="Zoom Fokus"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Zoom</span>
          </button>
          <div className="h-4 w-px bg-slate-700" />
          <button
            type="button"
            onClick={resetGaze}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset View</span>
          </button>
        </div>
      </div>
    </div>
  );
};
