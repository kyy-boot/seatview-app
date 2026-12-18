import React from 'react';
import { Calendar, Eye, MapPin, RotateCcw, Ticket } from 'lucide-react';
import { BookingOrder } from '../types';
import { formatIDR } from '../data/venues';

interface MyTicketsViewProps {
  bookings: BookingOrder[];
  onOpenTicket: (order: BookingOrder) => void;
  onExploreEvents: () => void;
  onResetDemo: () => void;
}

export const MyTicketsView: React.FC<MyTicketsViewProps> = ({
  bookings,
  onOpenTicket,
  onExploreEvents,
  onResetDemo,
}) => {
  return (
    <div className="mx-auto max-w-4xl py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Tiket Saya</h1>
          <p className="text-xs text-slate-400">
            Semua e-ticket yang telah Anda bayar tersimpan otomatis di sini.
          </p>
        </div>

        {bookings.length > 0 && (
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Data Demo</span>
          </button>
        )}
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/50 p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-500" />
          <h2 className="mt-3 text-base font-bold text-white">Belum Ada Tiket Aktif</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Pilih pertandingan bola atau film bioskop, cek view 3D dari kursinya, dan lakukan
            pembayaran untuk menerbitkan E-Ticket digital.
          </p>
          <button
            type="button"
            onClick={onExploreEvents}
            className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            Jelajah Event Sekarang
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((order) => (
            <div
              key={order.bookingCode}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-400">
                    {order.bookingCode}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                    {order.venueType === 'stadium' ? 'Stadion Bola' : 'Bioskop'}
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-white">{order.eventTitle}</h3>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    {order.venueName}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                    {order.dateLabel} • {order.timeLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Kursi:{' '}
                  <strong>
                    {order.seats.map((s) => `${s.rowLabel}${s.seatNumber}`).join(', ')}
                  </strong>{' '}
                  • Total: <strong className="text-emerald-400">{formatIDR(order.totalAmount)}</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenTicket(order)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Eye className="h-4 w-4" />
                <span>Buka E-Ticket QR</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
