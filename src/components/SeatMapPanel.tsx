import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Filter,
  GitCompare,
  Sparkles,
  Tv,
  Users,
} from 'lucide-react';
import { EventItem, Seat } from '../types';
import { formatEventPrice } from '../data/venues';

interface SeatMapPanelProps {
  event: EventItem;
  seats: Seat[];
  soldSeatIds: Set<string>;
  selectedSeats: Seat[];
  activeSeat: Seat;
  compareSeat: Seat | null;
  onPreviewSeat: (seat: Seat) => void;
  onToggleSelectSeat: (seat: Seat) => void;
  onSetCompareSeat: (seat: Seat | null) => void;
}

export const SeatMapPanel: React.FC<SeatMapPanelProps> = ({
  event,
  seats,
  soldSeatIds,
  selectedSeats,
  activeSeat,
  compareSeat,
  onPreviewSeat,
  onToggleSelectSeat,
  onSetCompareSeat,
}) => {
  const [activeSectorId, setActiveSectorId] = useState<string>(
    activeSeat.sectorId || event.sectors[0]?.id || ''
  );
  const [filterMode, setFilterMode] = useState<'all' | 'best' | 'clear'>('all');

  useEffect(() => {
    if (event.venueType === 'stadium' && activeSeat.sectorId) {
      setActiveSectorId(activeSeat.sectorId);
    }
  }, [event.venueType, activeSeat.sectorId]);

  // Ensure activeSectorId stays synced when activeSeat or event changes
  const currentSectorId =
    event.venueType === 'stadium'
      ? event.sectors.some((s) => s.id === activeSectorId)
        ? activeSectorId
        : event.sectors[0].id
      : 'all-studio';

  const selectedIds = useMemo(
    () => new Set(selectedSeats.map((s) => s.id)),
    [selectedSeats]
  );

  const handleSectorSelect = (sectorId: string) => {
    setActiveSectorId(sectorId);
    const sectorSeats = seats.filter(
      (s) => s.sectorId === sectorId && !soldSeatIds.has(s.id)
    );
    if (sectorSeats.length > 0) {
      // Pick the highest viewScore seat in that sector to preview immediately
      const best = [...sectorSeats].sort(
        (a, b) => b.metrics.viewScore - a.metrics.viewScore
      )[0];
      onPreviewSeat(best);
    }
  };

  const handleSmartRecommend = () => {
    const available = seats.filter((s) => !soldSeatIds.has(s.id));
    if (available.length === 0) return;
    const best = [...available].sort(
      (a, b) => b.metrics.viewScore - a.metrics.viewScore
    )[0];
    if (event.venueType === 'stadium') {
      setActiveSectorId(best.sectorId);
    }
    onPreviewSeat(best);
  };

  // Group seats by row for rendering
  const rowsGrouped = useMemo(() => {
    const filtered =
      event.venueType === 'stadium'
        ? seats.filter((s) => s.sectorId === currentSectorId)
        : seats;

    const map = new Map<string, Seat[]>();
    for (const seat of filtered) {
      const list = map.get(seat.rowLabel) || [];
      list.push(seat);
      map.set(seat.rowLabel, list);
    }
    return Array.from(map.entries());
  }, [seats, event.venueType, currentSectorId]);

  const currentSector = event.sectors.find((s) => s.id === currentSectorId);

  const passesFilter = (seat: Seat) => {
    if (filterMode === 'best') return seat.metrics.viewScore >= 8.8;
    if (filterMode === 'clear') return seat.metrics.obstruction === 'none';
    return true;
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 shadow-xl">
      {/* Header & Smart Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">
            {event.venueType === 'stadium'
              ? 'Peta Tribun & Pilih Kursi'
              : 'Denah Studio & Pilih Kursi'}
          </h2>
          <p className="text-xs text-slate-400">
            Klik kursi untuk melihat POV 3D, klik lagi atau tekan + untuk memilih
          </p>
        </div>

        <button
          type="button"
          onClick={handleSmartRecommend}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/25"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Cari View Terbaik</span>
        </button>
      </div>

      {/* STADIUM BOWL SELECTOR */}
      {event.venueType === 'stadium' && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Pilih Sektor (atau klik langsung di Stadion 3D)</span>
            <span className="font-semibold text-teal-300">
              {currentSector?.name}
            </span>
          </div>

          <div className="space-y-2">
            <div>
              <p className="mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Lower Bowl (101–116)
              </p>
              <div className="grid grid-cols-8 gap-1">
                {event.sectors
                  .filter((s) => s.bowlTier === 'lower')
                  .map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleSectorSelect(sec.id)}
                      title={`${sec.name} • ${formatEventPrice(sec.price, event.currency)}`}
                      className={`rounded-md border py-1 text-[10px] font-bold tabular-nums transition ${
                        currentSectorId === sec.id
                          ? 'border-teal-300 bg-teal-400/25 text-teal-100 shadow-sm shadow-teal-400/20'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-teal-500/40 hover:text-slate-100'
                      }`}
                    >
                      {sec.sectionNumber || sec.shortName}
                    </button>
                  ))}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Upper Club Level (201–216)
              </p>
              <div className="grid grid-cols-8 gap-1">
                {event.sectors
                  .filter((s) => s.bowlTier === 'upper')
                  .map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleSectorSelect(sec.id)}
                      title={`${sec.name} • ${formatEventPrice(sec.price, event.currency)}`}
                      className={`rounded-md border py-1 text-[10px] font-bold tabular-nums transition ${
                        currentSectorId === sec.id
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-sm shadow-amber-400/20'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-amber-500/40 hover:text-slate-100'
                      }`}
                    >
                      {sec.sectionNumber || sec.shortName}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          {(['all', 'best', 'clear'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                filterMode === mode
                  ? 'bg-slate-700 text-white'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode === 'all'
                ? 'Semua Kursi'
                : mode === 'best'
                ? 'View ≥ 8.8'
                : 'Bebas Halangan'}
            </button>
          ))}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded bg-slate-700 ring-1 ring-slate-500" /> Tersedia
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Dipilih
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded ring-2 ring-cyan-400 bg-cyan-500/30" /> Preview 3D
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded bg-slate-800 opacity-40" /> Terjual
          </span>
        </div>
      </div>

      {/* Cinema Screen Header Bar */}
      {event.venueType === 'cinema' && (
        <div className="mt-1 flex flex-col items-center">
          <div className="h-2.5 w-4/5 rounded-full bg-gradient-to-r from-transparent via-sky-400/80 to-transparent shadow-[0_6px_22px_rgba(56,189,248,0.45)]" />
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-sky-300 uppercase">
            <Tv className="h-3.5 w-3.5" />
            <span>Layar {event.cinemaInfo?.screenSize}</span>
          </div>
        </div>
      )}

      {/* Detailed Seat Grid */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60 p-3">
        <div className="flex min-w-[440px] flex-col gap-1.5">
          {rowsGrouped.map(([rowLabel, rowSeats]) => {
            const half = Math.ceil(rowSeats.length / 2);
            const isVipRow = rowSeats[0]?.tierId === 'vvip' || rowSeats[0]?.tierId === 'vip';
            return (
              <div key={rowLabel} className="flex items-center justify-center gap-2">
                <span className="w-5 text-center text-[11px] font-bold text-slate-500">
                  {rowLabel}
                </span>

                <div className="flex items-center gap-1">
                  {rowSeats.map((seat, idx) => {
                    const isSold = soldSeatIds.has(seat.id);
                    const isSelected = selectedIds.has(seat.id);
                    const isActive = activeSeat.id === seat.id;
                    const isCompared = compareSeat?.id === seat.id;
                    const matchedFilter = passesFilter(seat);

                    return (
                      <React.Fragment key={seat.id}>
                        {event.venueType === 'cinema' && idx === half && (
                          <div className="w-4" aria-hidden="true" />
                        )}
                        <button
                          type="button"
                          disabled={isSold}
                          onClick={() => {
                            onPreviewSeat(seat);
                          }}
                          onDoubleClick={() => {
                            if (!isSold) onToggleSelectSeat(seat);
                          }}
                          title={`Kursi ${seat.rowLabel}${seat.seatNumber} • View ${seat.metrics.viewScore}/10 • ${formatEventPrice(seat.price, event.currency)}`}
                          className={`relative flex h-7 ${
                            seat.isCouple ? 'w-9' : 'w-7'
                          } items-center justify-center rounded-md text-[10px] font-bold transition-all ${
                            isSold
                              ? 'cursor-not-allowed bg-slate-800/50 text-slate-600 line-through'
                              : isSelected
                              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30 hover:bg-emerald-400'
                              : isActive
                              ? 'bg-cyan-500/30 text-cyan-200 ring-2 ring-cyan-400 scale-110 z-10'
                              : isCompared
                              ? 'bg-amber-500/25 text-amber-200 ring-2 ring-amber-400'
                              : isVipRow
                              ? 'bg-amber-500/15 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30'
                              : 'bg-slate-800 text-slate-200 border border-slate-700 hover:border-cyan-400 hover:bg-slate-700'
                          } ${!matchedFilter && !isSold && !isSelected ? 'opacity-25' : ''}`}
                        >
                          {isSelected ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            seat.seatNumber
                          )}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>

                <span className="w-5 text-center text-[11px] font-bold text-slate-500">
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Seat Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/90 p-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl font-extrabold text-slate-950"
            style={{ backgroundColor: activeSeat.color }}
          >
            {activeSeat.rowLabel}
            {activeSeat.seatNumber}
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <span>{activeSeat.tierName}</span>
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-400">
                View {activeSeat.metrics.viewScore}/10
              </span>
            </div>
            <div className="text-xs text-slate-400">
              {formatEventPrice(activeSeat.price, event.currency)} • {activeSeat.metrics.accessNote}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onSetCompareSeat(
                compareSeat?.id === activeSeat.id ? null : activeSeat
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              compareSeat?.id === activeSeat.id
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>
              {compareSeat?.id === activeSeat.id
                ? 'Batal Bandingkan'
                : compareSeat
                ? 'Ganti Pembanding'
                : 'Bandingkan View'}
            </span>
          </button>

          <button
            type="button"
            disabled={soldSeatIds.has(activeSeat.id)}
            onClick={() => onToggleSelectSeat(activeSeat)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              selectedIds.has(activeSeat.id)
                ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30'
                : 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400'
            }`}
          >
            {selectedIds.has(activeSeat.id) ? (
              <span>Hapus dari Pilihan</span>
            ) : (
              <span>+ Pilih Kursi Ini ({formatEventPrice(activeSeat.price, event.currency)})</span>
            )}
          </button>
        </div>
      </div>

      {/* Seat View Analytics & Side-by-Side Comparison */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-300">
              Analisis Pandangan Kursi {activeSeat.rowLabel}
              {activeSeat.seatNumber}
            </span>
            <span className="text-xs font-extrabold text-emerald-400">
              {activeSeat.metrics.viewScore} / 10
            </span>
          </div>
          <div className="space-y-1.5 text-xs text-slate-400">
            <div className="flex justify-between">
              <span>Jarak ke Fokus Utama</span>
              <span className="font-semibold text-slate-200">
                {activeSeat.metrics.distanceMeters} meter
              </span>
            </div>
            <div className="flex justify-between">
              <span>Sudut Leher / Elevasi</span>
              <span className="font-semibold text-slate-200">
                {activeSeat.metrics.neckAngleDeg > 0
                  ? `+${activeSeat.metrics.neckAngleDeg}° (Menengadah)`
                  : `${activeSeat.metrics.neckAngleDeg}° (Menunduk Nyaman)`}
              </span>
            </div>
            <div className="flex items-start justify-between gap-2 pt-1">
              <span className="shrink-0">Status Halangan</span>
              <span
                className={`text-right font-semibold ${
                  activeSeat.metrics.obstruction === 'none'
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              >
                {activeSeat.metrics.obstruction !== 'none' && (
                  <AlertTriangle className="mr-1 inline h-3 w-3" />
                )}
                {activeSeat.metrics.obstructionLabel}
              </span>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {activeSeat.metrics.highlights.map((h) => (
              <span
                key={h}
                className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300"
              >
                ✓ {h}
              </span>
            ))}
          </div>
        </div>

        {/* Compare Box */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          {compareSeat ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <GitCompare className="h-3.5 w-3.5" />
                  Perbandingan vs {compareSeat.rowLabel}
                  {compareSeat.seatNumber}
                </span>
                <button
                  type="button"
                  onClick={() => onPreviewSeat(compareSeat)}
                  className="text-[11px] font-semibold text-cyan-400 hover:underline"
                >
                  Lihat 3D
                </button>
              </div>
              <div className="space-y-1.5 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>Skor View</span>
                  <span className="font-bold text-slate-200">
                    {activeSeat.metrics.viewScore} vs {compareSeat.metrics.viewScore}{' '}
                    <span
                      className={
                        activeSeat.metrics.viewScore >= compareSeat.metrics.viewScore
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }
                    >
                      (
                      {activeSeat.metrics.viewScore >= compareSeat.metrics.viewScore
                        ? `${activeSeat.rowLabel}${activeSeat.seatNumber} unggul`
                        : `${compareSeat.rowLabel}${compareSeat.seatNumber} unggul`}
                      )
                    </span>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Jarak</span>
                  <span className="font-semibold text-slate-200">
                    {activeSeat.metrics.distanceMeters}m vs {compareSeat.metrics.distanceMeters}m
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Selisih Harga</span>
                  <span className="font-semibold text-slate-200">
                    {formatEventPrice(Math.abs(activeSeat.price - compareSeat.price), event.currency)}
                  </span>
                </div>
                <p className="pt-1 text-[11px] text-slate-400">
                  Klik <strong className="text-cyan-300">Lihat 3D</strong> untuk langsung melompat
                  antara kedua kursi dan merasakan bedanya.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
              <Users className="mb-1.5 h-5 w-5 text-slate-600" />
              <p className="font-medium text-slate-400">Mode Bandingkan Kursi</p>
              <p className="mt-0.5 text-[11px]">
                Tekan tombol <strong>Bandingkan View</strong> lalu klik kursi lain untuk melihat
                perbandingan skor, jarak, & harga.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
