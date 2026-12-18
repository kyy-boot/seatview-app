import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  Eye,
  Film,
  MapPin,
  Search,
  Sparkles,
  Star,
  Ticket,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  EVENTS,
  buildDefaultSoldSeatIds,
  formatEventPrice,
  generateSeatsForEvent,
} from './data/venues';
import { BookingOrder, EventItem, Seat, VenueType } from './types';
import { createBooking, fetchBookings, resetDemoBookings } from './services/bookingService';
import { Venue3DViewer } from './components/Venue3DViewer';
import { SeatMapPanel } from './components/SeatMapPanel';
import { CheckoutModal } from './components/CheckoutModal';
import { ETicketModal } from './components/ETicketModal';
import { BusinessInsightsView } from './components/BusinessInsightsView';
import { MyTicketsView } from './components/MyTicketsView';

type TabPage = 'explore' | 'tickets' | 'business';

export function App() {
  const [activeTab, setActiveTab] = useState<TabPage>('explore');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VenueType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [bookings, setBookings] = useState<BookingOrder[]>([]);

  // Seat selection & 3D preview state
  const [activeSeat, setActiveSeat] = useState<Seat | null>(null);
  const [compareSeat, setCompareSeat] = useState<Seat | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<Seat[]>([]);

  // Modals
  const [showCheckout, setShowCheckout] = useState(false);
  const [issuedTicket, setIssuedTicket] = useState<BookingOrder | null>(null);

  useEffect(() => {
    fetchBookings().then(setBookings);
  }, []);

  const eventSeats = useMemo(() => {
    if (!selectedEvent) return [];
    return generateSeatsForEvent(selectedEvent);
  }, [selectedEvent]);

  const soldSeatIds = useMemo(() => {
    if (!selectedEvent) return new Set<string>();
    const set = buildDefaultSoldSeatIds(selectedEvent, eventSeats);
    for (const order of bookings) {
      if (order.eventId === selectedEvent.id) {
        order.seats.forEach((s) => set.add(s.id));
      }
    }
    return set;
  }, [selectedEvent, eventSeats, bookings]);

  const openEventWorkspace = (ev: EventItem) => {
    const generated = generateSeatsForEvent(ev);
    const sold = buildDefaultSoldSeatIds(ev, generated);
    bookings
      .filter((b) => b.eventId === ev.id)
      .forEach((b) => b.seats.forEach((s) => sold.add(s.id)));

    const available = generated.filter((s) => !sold.has(s.id));
    const bestInitial =
      [...available].sort((a, b) => b.metrics.viewScore - a.metrics.viewScore)[0] ||
      generated[0];

    setSelectedEvent(ev);
    setActiveSeat(bestInitial);
    setCompareSeat(null);
    setSelectedSeats([]);
    setActiveTab('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSelectSeat = (seat: Seat) => {
    if (soldSeatIds.has(seat.id)) return;
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) {
        return prev.filter((s) => s.id !== seat.id);
      }
      return [...prev, seat];
    });
  };

  const handleInstantCheckout = () => {
    if (!activeSeat) return;
    if (selectedSeats.length === 0 && !soldSeatIds.has(activeSeat.id)) {
      setSelectedSeats([activeSeat]);
    }
    setShowCheckout(true);
  };

  const handleCompletePayment = async (order: BookingOrder) => {
    const saved = await createBooking(order);
    setBookings((prev) => [saved, ...prev]);
    setShowCheckout(false);
    setSelectedSeats([]);
    setIssuedTicket(saved);
  };

  const handleResetDemo = async () => {
    await resetDemoBookings();
    setBookings([]);
  };

  const filteredEvents = useMemo(() => {
    return EVENTS.filter((ev) => {
      if (categoryFilter !== 'all' && ev.venueType !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ev.title.toLowerCase().includes(q) ||
          ev.venueName.toLowerCase().includes(q) ||
          ev.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [categoryFilter, searchQuery]);

  const totalSelectedPrice = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setSelectedEvent(null);
              setActiveTab('explore');
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Eye className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-white">
                Seat<span className="text-emerald-400">View</span>
              </span>
              <p className="hidden text-[10px] font-medium text-slate-400 sm:block">
                Lihat View Aslinya, Baru Bayar Kursinya
              </p>
            </div>
          </button>

          <nav className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('explore');
                setSelectedEvent(null);
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'explore'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Jelajah Event</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('tickets');
                setSelectedEvent(null);
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'tickets'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>Tiket Saya</span>
              {bookings.length > 0 && (
                <span className="rounded-full bg-emerald-500 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-950">
                  {bookings.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('business');
                setSelectedEvent(null);
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                activeTab === 'business'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ide Bisnis & Pitch</span>
              <span className="sm:hidden">Bisnis</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 pb-28 sm:px-6">
        {activeTab === 'tickets' ? (
          <MyTicketsView
            bookings={bookings}
            onOpenTicket={(order) => setIssuedTicket(order)}
            onExploreEvents={() => setActiveTab('explore')}
            onResetDemo={handleResetDemo}
          />
        ) : activeTab === 'business' ? (
          <BusinessInsightsView />
        ) : selectedEvent && activeSeat ? (
          /* EVENT SEAT-VIEW 3D WORKSPACE */
          <div className="py-5 space-y-5">
            {/* Back + Event Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 uppercase">
                      {selectedEvent.categoryBadge}
                    </span>
                    <span className="text-xs text-slate-400">
                      {selectedEvent.venueName} • {selectedEvent.city}
                    </span>
                  </div>
                  <h1 className="mt-0.5 text-lg font-extrabold text-white sm:text-xl">
                    {selectedEvent.title}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-emerald-400" />
                  {selectedEvent.dateLabel} • {selectedEvent.timeLabel}
                </span>
                <span className="flex items-center gap-1 text-amber-400 font-bold">
                  <Star className="h-4 w-4 fill-amber-400" />
                  {selectedEvent.rating} ({selectedEvent.reviewCount})
                </span>
              </div>
            </div>

            {/* Split Layout: Left 3D POV Viewport + Right Interactive Seat Map */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <Venue3DViewer
                  event={selectedEvent}
                  activeSeat={activeSeat}
                  allSeats={eventSeats}
                  soldSeatIds={soldSeatIds}
                  selectedSeats={selectedSeats}
                  onSwitchSeat={(seat) => setActiveSeat(seat)}
                />

                {/* Helpful Contextual Tip Banner */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs text-slate-300">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <p className="font-bold text-white">
                        Simulasi Pandangan Asli dari Kursi {activeSeat.rowLabel}
                        {activeSeat.seatNumber}
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        {selectedEvent.venueType === 'stadium'
                          ? 'Coba pindah ke Tribun Utara/Selatan untuk rasakan view di belakang gawang, atau naik ke VVIP Skybox & Timur Atas untuk melihat formasi lapangan utuh.'
                          : 'Coba klik Baris A vs Baris H untuk membandingkan langsung seberapa mendongak leher Anda ke layar raksasa!'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <SeatMapPanel
                  event={selectedEvent}
                  seats={eventSeats}
                  soldSeatIds={soldSeatIds}
                  selectedSeats={selectedSeats}
                  activeSeat={activeSeat}
                  compareSeat={compareSeat}
                  onPreviewSeat={(seat) => setActiveSeat(seat)}
                  onToggleSelectSeat={handleToggleSelectSeat}
                  onSetCompareSeat={setCompareSeat}
                />
              </div>
            </div>

            {/* Sticky Bottom Instant Checkout Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur-xl">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 sm:flex">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    {selectedSeats.length > 0 ? (
                      <>
                        <p className="text-xs font-bold text-white">
                          {selectedSeats.length} Kursi Dipilih:{' '}
                          <span className="text-emerald-400">
                            {selectedSeats
                              .map((s) => `${s.rowLabel}${s.seatNumber}`)
                              .join(', ')}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400">
                          Total Tiket:{' '}
                          <strong className="text-white">
                            {formatEventPrice(totalSelectedPrice, selectedEvent.currency)}
                          </strong>
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-bold text-white">
                          Sedang Preview: Kursi {activeSeat.rowLabel}
                          {activeSeat.seatNumber} ({activeSeat.sectorName})
                        </p>
                        <p className="text-xs text-slate-400">
                          Harga:{' '}
                          <strong className="text-emerald-400">
                            {formatEventPrice(activeSeat.price, selectedEvent.currency)}
                          </strong>{' '}
                          • View cocok? Langsung bayar sekarang!
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedSeats.length === 0 && soldSeatIds.has(activeSeat.id)}
                  onClick={handleInstantCheckout}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 disabled:opacity-50 sm:text-sm"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>
                    {selectedSeats.length > 0
                      ? `Bayar Sekarang (${formatEventPrice(totalSelectedPrice, selectedEvent.currency)})`
                      : `Cocok! Pesan & Bayar (${formatEventPrice(activeSeat.price, selectedEvent.currency)})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* LANDING & EVENT CATALOG */
          <div className="space-y-8 py-6">
            {/* Hero Banner */}
            <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950/50 p-6 sm:p-10">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                  <Eye className="h-3.5 w-3.5" />
                  <span>Pertama di Indonesia • Live 3D Seat-View Ticketing</span>
                </div>
                <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                  Jangan Beli Kucing dalam Karung.{' '}
                  <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                    Lihat View Kursinya Dulu!
                  </span>
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                  Rasakan sudut pandang nyata dari kursi stadion sepak bola atau studio bioskop
                  secara 3D interaktif 360° sebelum membayar. Begitu view-nya cocok, langsung checkout
                  dengan QRIS & Virtual Account.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openEventWorkspace(EVENTS[0])}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 sm:text-sm"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>Coba Demo Velmora Park 3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const imax = EVENTS.find((e) => e.venueType === 'cinema') || EVENTS[0];
                      openEventWorkspace(imax);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-xs font-bold text-white transition hover:border-sky-400/50 hover:bg-slate-800 sm:text-sm"
                  >
                    <Film className="h-4 w-4 text-sky-400" />
                    <span>Coba Demo Bioskop IMAX 3D</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Filter & Search Bar */}
            <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: 'Semua Event', icon: Sparkles },
                  { id: 'stadium', label: 'Pertandingan Bola', icon: Trophy },
                  { id: 'cinema', label: 'Bioskop Premium', icon: Film },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = categoryFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryFilter(tab.id as 'all' | VenueType)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        active
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Cari pertandingan, film, stadion..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </section>

            {/* Events Grid */}
            <section className="grid gap-5 md:grid-cols-2">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/75 transition hover:border-emerald-500/50 hover:shadow-2xl hover:shadow-emerald-500/10"
                >
                  <div className={`bg-gradient-to-br ${ev.posterGradient} p-6`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur">
                        {ev.venueType === 'stadium' ? (
                          <Trophy className="h-3 w-3" />
                        ) : (
                          <Film className="h-3 w-3 text-sky-400" />
                        )}
                        {ev.categoryBadge}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-amber-400">
                        <Star className="h-3 w-3 fill-amber-400" /> {ev.rating}
                      </span>
                    </div>

                    <h2 className="mt-4 text-xl font-extrabold text-white group-hover:text-emerald-300 transition">
                      {ev.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-300">{ev.subtitle}</p>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-6 pt-4">
                    <div className="space-y-2 text-xs text-slate-400">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-emerald-400" />
                        <span className="font-medium text-slate-200">
                          {ev.venueName} • {ev.city}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-emerald-400" />
                        <span>
                          {ev.dateLabel} • {ev.timeLabel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
                      <div>
                        <p className="text-[11px] text-slate-400">Mulai dari</p>
                        <p className="text-base font-extrabold text-white">
                          {formatEventPrice(ev.minPrice, ev.currency)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEventWorkspace(ev)}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                      >
                        <Eye className="h-4 w-4" />
                        <span>Pilih Kursi & Lihat 3D</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      {/* Checkout Modal */}
      {showCheckout && selectedEvent && selectedSeats.length > 0 && (
        <CheckoutModal
          event={selectedEvent}
          selectedSeats={selectedSeats}
          onRemoveSeat={(seatId) => {
            setSelectedSeats((prev) => prev.filter((s) => s.id !== seatId));
          }}
          onClose={() => setShowCheckout(false)}
          onCompletePayment={handleCompletePayment}
        />
      )}

      {/* Issued E-Ticket Modal */}
      {issuedTicket && (
        <ETicketModal
          order={issuedTicket}
          onClose={() => setIssuedTicket(null)}
        />
      )}
    </div>
  );
}

export default App;
