import React from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Printer,
  Ticket,
  X,
} from 'lucide-react';
import { BookingOrder } from '../types';
import { formatIDR } from '../data/venues';

interface ETicketModalProps {
  order: BookingOrder;
  onClose: () => void;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const ETicketModal: React.FC<ETicketModalProps> = ({ order, onClose }) => {
  const seed = hashSeed(order.bookingCode);

  // Generate deterministic 13x13 QR matrix modules
  const qrCells: { x: number; y: number }[] = [];
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const inTopLeft = r < 5 && c < 5;
      const inTopRight = r < 5 && c > 9;
      const inBotLeft = r > 9 && c < 5;
      if (inTopLeft || inTopRight || inBotLeft) continue;
      const bit = ((seed >> ((r * 15 + c) % 24)) ^ (r * 3 + c * 7)) & 1;
      if (bit === 1) {
        qrCells.push({ x: c, y: r });
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-emerald-500/30 bg-slate-900 shadow-2xl">
        {/* Top bar */}
        <div className="no-print flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-sm font-extrabold">Pembayaran Berhasil • E-Ticket Terbit</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Ticket Card */}
        <div className="p-6">
          <div className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950">
            <div className="bg-gradient-to-r from-emerald-600 to-cyan-600 px-5 py-4 text-slate-950">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ticket className="h-5 w-5" />
                  <span className="text-xs font-extrabold tracking-widest uppercase">
                    SeatView Verified E-Ticket
                  </span>
                </div>
                <span className="rounded-full bg-slate-950/20 px-2.5 py-0.5 font-mono text-xs font-bold">
                  {order.bookingCode}
                </span>
              </div>
              <h3 className="mt-2 text-xl font-extrabold leading-tight">
                {order.eventTitle}
              </h3>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2 text-slate-300">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-bold text-white">{order.venueName}</p>
                    <p className="text-slate-400">{order.gate}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-slate-300">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <div>
                    <p className="font-bold text-white">{order.dateLabel}</p>
                    <p className="flex items-center gap-1 text-slate-400">
                      <Clock className="h-3 w-3" /> {order.timeLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* Seats List */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  Detail Kursi & Verifikasi View
                </p>
                <div className="space-y-2">
                  {order.seats.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-white">
                          Kursi {s.rowLabel}
                          {s.seatNumber}
                        </span>{' '}
                        <span className="text-slate-400">— {s.sectorName}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                        <Eye className="h-3 w-3" /> {s.metrics.viewScore}/10
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* QR Check-in */}
              <div className="flex flex-col items-center justify-between gap-4 border-t border-dashed border-slate-700 pt-4 sm:flex-row">
                <div className="text-left text-xs">
                  <p className="text-slate-400">Pemesan</p>
                  <p className="font-bold text-white">{order.customerName}</p>
                  <p className="text-slate-400">{order.customerEmail}</p>
                  <p className="mt-2 text-slate-400">
                    Total Dibayar:{' '}
                    <span className="font-extrabold text-emerald-400">
                      {formatIDR(order.totalAmount)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col items-center rounded-xl bg-white p-2.5">
                  <svg viewBox="0 0 150 150" className="h-28 w-28">
                    <rect width="150" height="150" fill="#fff" />
                    {/* 3 corner finder patterns */}
                    {[
                      [5, 5],
                      [105, 5],
                      [5, 105],
                    ].map(([fx, fy], idx) => (
                      <g key={idx}>
                        <rect x={fx} y={fy} width="40" height="40" fill="#0f172a" rx="4" />
                        <rect x={fx + 6} y={fy + 6} width="28" height="28" fill="#fff" />
                        <rect x={fx + 12} y={fy + 12} width="16" height="16" fill="#0f172a" />
                      </g>
                    ))}
                    {qrCells.map((cell, idx) => (
                      <rect
                        key={idx}
                        x={cell.x * 10}
                        y={cell.y * 10}
                        width="8.5"
                        height="8.5"
                        fill="#0f172a"
                      />
                    ))}
                  </svg>
                  <span className="mt-1 font-mono text-[10px] font-bold text-slate-800">
                    {order.bookingCode}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="no-print mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Selesai & Kembali
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
