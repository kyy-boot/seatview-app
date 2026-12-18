import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  AddonItem,
  BookingOrder,
  EventItem,
  PaymentMethod,
  Seat,
} from '../types';
import { ADDONS, PROMO_CODES, formatIDR } from '../data/venues';

interface CheckoutModalProps {
  event: EventItem;
  selectedSeats: Seat[];
  onRemoveSeat: (seatId: string) => void;
  onClose: () => void;
  onCompletePayment: (order: BookingOrder) => Promise<void>;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  event,
  selectedSeats,
  onRemoveSeat,
  onClose,
  onCompletePayment,
}) => {
  const availableAddons = useMemo(
    () =>
      ADDONS.filter(
        (a) => a.venueType === 'all' || a.venueType === event.venueType
      ),
    [event.venueType]
  );

  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [customerName, setCustomerName] = useState('Dzaky Pratama');
  const [customerEmail, setCustomerEmail] = useState('dzaky@seatview.id');
  const [customerPhone, setCustomerPhone] = useState('0812-3456-7890');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qris');

  const [phase, setPhase] = useState<'form' | 'awaiting_payment' | 'processing'>('form');
  const [secondsLeft, setSecondsLeft] = useState(900);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (phase !== 'awaiting_payment') return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  const seatsSubtotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price, 0),
    [selectedSeats]
  );

  const addonsSubtotal = useMemo(
    () =>
      availableAddons.reduce(
        (sum, item) => sum + item.price * (addonQty[item.id] || 0),
        0
      ),
    [availableAddons, addonQty]
  );

  const discountAmount = useMemo(() => {
    if (!appliedPromo || !PROMO_CODES[appliedPromo]) return 0;
    const promo = PROMO_CODES[appliedPromo];
    const base = seatsSubtotal + addonsSubtotal;
    if (promo.discountType === 'percent') {
      return Math.round((base * promo.value) / 100);
    }
    return Math.min(base, promo.value);
  }, [appliedPromo, seatsSubtotal, addonsSubtotal]);

  const serviceFee = selectedSeats.length * 10000;
  const totalAmount = Math.max(0, seatsSubtotal + addonsSubtotal - discountAmount + serviceFee);

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (PROMO_CODES[code]) {
      setAppliedPromo(code);
      setPromoMsg({ ok: true, text: `Berhasil: ${PROMO_CODES[code].label}` });
    } else {
      setAppliedPromo(null);
      setPromoMsg({
        ok: false,
        text: 'Kode tidak ditemukan. Coba: VIEWPERTAMA atau HEMAT50',
      });
    }
  };

  const handleProceedToPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerEmail.trim()) {
      setErrorMsg('Mohon lengkapi nama dan email pemesan.');
      return;
    }
    setErrorMsg(null);
    setPhase('awaiting_payment');
  };

  const handleConfirmPayment = async () => {
    setPhase('processing');
    setErrorMsg(null);
    await new Promise((r) => setTimeout(r, 950));

    const bookingCode = `SV-${event.venueType === 'stadium' ? 'STD' : 'CIN'}-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;

    const selectedAddonList: { item: AddonItem; qty: number }[] = availableAddons
      .filter((item) => (addonQty[item.id] || 0) > 0)
      .map((item) => ({ item, qty: addonQty[item.id] }));

    const order: BookingOrder = {
      bookingCode,
      eventId: event.id,
      eventTitle: event.title,
      venueName: event.venueName,
      venueType: event.venueType,
      dateLabel: event.dateLabel,
      timeLabel: event.timeLabel,
      gate: selectedSeats[0]?.metrics.accessNote.split('•')[0]?.trim() || 'Main Gate',
      seats: selectedSeats,
      addons: selectedAddonList,
      promoCode: appliedPromo || undefined,
      discountAmount,
      serviceFee,
      totalAmount,
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerPhone: customerPhone.trim(),
      paymentMethod,
      status: 'paid',
      createdAt: new Date().toISOString(),
    };

    try {
      await onCompletePayment(order);
    } catch (err) {
      setPhase('form');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6 backdrop-blur-md">
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Checkout & Pembayaran Instan
            </h2>
            <p className="text-xs text-slate-400">
              {event.title} • {event.venueName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-300">
              {errorMsg}
            </div>
          )}

          {phase === 'form' ? (
            <form onSubmit={handleProceedToPay} className="grid gap-6 lg:grid-cols-12">
              {/* Left Column: Seats, Addons, Customer Info */}
              <div className="space-y-5 lg:col-span-7">
                {/* Selected Seats */}
                <div>
                  <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-400 uppercase">
                    Kursi Pilihan Anda ({selectedSeats.length})
                  </h3>
                  <div className="space-y-2">
                    {selectedSeats.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-sm font-bold text-white">
                            <span>
                              Kursi {s.rowLabel}
                              {s.seatNumber}
                            </span>
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                              View {s.metrics.viewScore}/10
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">{s.sectorName}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-slate-200">
                            {formatIDR(s.price)}
                          </span>
                          {selectedSeats.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveSeat(s.id)}
                              className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Add-ons */}
                <div>
                  <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-400 uppercase">
                    Tambahan Ekstra (Opsional)
                  </h3>
                  <div className="space-y-2">
                    {availableAddons.map((addon) => {
                      const q = addonQty[addon.id] || 0;
                      return (
                        <div
                          key={addon.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                        >
                          <div className="pr-3">
                            <p className="text-xs font-bold text-white">{addon.name}</p>
                            <p className="text-[11px] text-slate-400">{addon.description}</p>
                            <p className="mt-0.5 text-xs font-semibold text-emerald-400">
                              {formatIDR(addon.price)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setAddonQty((prev) => ({
                                  ...prev,
                                  [addon.id]: Math.max(0, (prev[addon.id] || 0) - 1),
                                }))
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-4 text-center text-xs font-bold text-white">
                              {q}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setAddonQty((prev) => ({
                                  ...prev,
                                  [addon.id]: (prev[addon.id] || 0) + 1,
                                }))
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Customer Info */}
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                    Data Penerima E-Ticket
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Nomor WhatsApp
                      </label>
                      <input
                        type="text"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Email Pengiriman Tiket
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Promo, Payment Method, Summary */}
              <div className="space-y-4 lg:col-span-5">
                {/* Promo Code */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-300">
                    <Tag className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Kode Promo</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Coba: VIEWPERTAMA"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white uppercase placeholder:normal-case focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-emerald-400 hover:bg-slate-700"
                    >
                      Pakai
                    </button>
                  </div>
                  {promoMsg && (
                    <p
                      className={`mt-1.5 text-[11px] font-medium ${
                        promoMsg.ok ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {promoMsg.text}
                    </p>
                  )}
                </div>

                {/* Payment Method */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <h3 className="mb-2.5 text-xs font-bold tracking-wider text-slate-400 uppercase">
                    Metode Pembayaran
                  </h3>
                  <div className="space-y-2">
                    {[
                      { id: 'qris', label: 'QRIS Instan (Semua E-Wallet & M-Banking)', icon: QrCode },
                      { id: 'va_bca', label: 'BCA Virtual Account', icon: CreditCard },
                      { id: 'va_mandiri', label: 'Mandiri Virtual Account', icon: CreditCard },
                      { id: 'ewallet_gopay', label: 'GoPay / OVO / DANA', icon: Smartphone },
                      { id: 'card', label: 'Kartu Kredit / Debit Visa & Mastercard', icon: CreditCard },
                    ].map((pm) => {
                      const Icon = pm.icon;
                      const active = paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPaymentMethod(pm.id as PaymentMethod)}
                          className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                            active
                              ? 'border-emerald-500 bg-emerald-500/15 text-white'
                              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <Icon className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                          <span>{pm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Total Breakdown */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Harga Tiket ({selectedSeats.length} kursi)</span>
                    <span className="text-slate-200">{formatIDR(seatsSubtotal)}</span>
                  </div>
                  {addonsSubtotal > 0 && (
                    <div className="flex justify-between text-slate-400">
                      <span>Tambahan Add-ons</span>
                      <span className="text-slate-200">{formatIDR(addonsSubtotal)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-400">
                    <span>Biaya Layanan Platform</span>
                    <span className="text-slate-200">{formatIDR(serviceFee)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>Diskon Promo ({appliedPromo})</span>
                      <span>-{formatIDR(discountAmount)}</span>
                    </div>
                  )}
                  <div className="border-t border-slate-800 pt-2.5 flex justify-between text-base font-extrabold text-white">
                    <span>Total Bayar</span>
                    <span className="text-emerald-400">{formatIDR(totalAmount)}</span>
                  </div>

                  <button
                    type="submit"
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Lanjut ke Pembayaran</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* Awaiting Payment / QRIS / VA Simulation Screen */
            <div className="mx-auto max-w-md py-4 text-center">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
                <Clock className="h-3.5 w-3.5" />
                <span>Selesaikan dalam {mins}:{secs}</span>
              </div>
              <h3 className="text-xl font-extrabold text-white">
                Total: {formatIDR(totalAmount)}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Kursi Anda dikunci sementara selama proses pembayaran berlangsung.
              </p>

              <div className="my-5 rounded-2xl border border-slate-700 bg-white p-5 text-slate-900 shadow-xl">
                {paymentMethod === 'qris' || paymentMethod === 'ewallet_gopay' ? (
                  <div className="flex flex-col items-center">
                    <div className="mb-2 text-xs font-extrabold tracking-wider uppercase text-slate-700">
                      {paymentMethod === 'qris' ? 'QRIS SEATVIEW PAY' : 'E-WALLET QR'}
                    </div>
                    {/* Crisp SVG QR pattern */}
                    <svg viewBox="0 0 120 120" className="h-44 w-44 rounded-lg border border-slate-200 p-2">
                      <rect width="120" height="120" fill="#ffffff" />
                      {[
                        [8, 8, 28, 28],
                        [84, 8, 28, 28],
                        [8, 84, 28, 28],
                      ].map(([x, y, w, h], i) => (
                        <g key={i}>
                          <rect x={x} y={y} width={w} height={h} fill="#0f172a" rx="3" />
                          <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} fill="#ffffff" />
                          <rect x={x + 9} y={y + 9} width={w - 18} height={h - 18} fill="#0f172a" />
                        </g>
                      ))}
                      {Array.from({ length: 42 }).map((_, idx) => {
                        const r = (idx * 7) % 10;
                        const c = (idx * 13) % 10;
                        const x = 42 + (c % 6) * 6;
                        const y = 14 + (r % 14) * 6;
                        if (x > 78 && y < 38) return null;
                        return <rect key={idx} x={x} y={y} width="4.5" height="4.5" fill="#0f172a" />;
                      })}
                      <rect x="48" y="48" width="24" height="24" rx="4" fill="#10b981" />
                      <text x="60" y="64" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="bold">
                        SV
                      </text>
                    </svg>
                    <p className="mt-2 text-[11px] font-medium text-slate-500">
                      Scan menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking
                    </p>
                  </div>
                ) : (
                  <div className="py-4">
                    <p className="text-xs font-bold uppercase text-slate-500">
                      Nomor Virtual Account / Referensi
                    </p>
                    <p className="mt-2 font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                      8801 0812 9942 7710
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      Atas Nama: <strong>PT SeatView Indonesia</strong>
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={phase === 'processing'}
                  onClick={handleConfirmPayment}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {phase === 'processing' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Memverifikasi Pembayaran & Menerbitkan Tiket...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Konfirmasi & Bayar Sekarang</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={phase === 'processing'}
                  onClick={() => setPhase('form')}
                  className="rounded-xl py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Kembali Ubah Data / Metode
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
