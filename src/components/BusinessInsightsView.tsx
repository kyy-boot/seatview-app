import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  DollarSign,
  Eye,
  Film,
  Layers,
  ShieldCheck,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { formatIDR } from '../data/venues';

export const BusinessInsightsView: React.FC = () => {
  const [monthlyTickets, setMonthlyTickets] = useState(25000);
  const serviceFee = 10000;
  const conversionBoost = 0.28; // +28% conversion uplift
  const extraTickets = Math.round(monthlyTickets * conversionBoost);
  const projectedFeeRevenue = (monthlyTickets + extraTickets) * serviceFee;
  const saasPartners = 12;
  const saasRevenue = saasPartners * 15000000;

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-6">
      {/* Pitch Header */}
      <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-950 p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
          <TrendingUp className="h-3.5 w-3.5" />
          <span>Business Model & Value Proposition</span>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
          SeatView: Solusi Anti-Menyesal Saat Beli Tiket Stadion & Bioskop
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">
          Membantu calon penonton melihat simulasi sudut pandang 3D (POV) asli dari setiap kursi
          sebelum membayar, sehingga menghilangkan keraguan beli dan meningkatkan konversi
          penjualan bagi pengelola venue.
        </p>
      </div>

      {/* Problem vs Solution */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-rose-500/25 bg-slate-900/70 p-6">
          <h2 className="text-base font-extrabold text-rose-300">
            Celah Masalah Saat Ini (Pain Points)
          </h2>
          <ul className="mt-4 space-y-3 text-xs text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" />
              <span>
                <strong>Denah 2D Membingungkan:</strong> Pembeli hanya melihat kotak nomor kursi
                tanpa tahu seberapa jauh lapangan, seberapa curam sudut leher ke layar IMAX, atau
                apakah ada pagar penghalang.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" />
              <span>
                <strong>Keraguan Membeli Kursi Sisa:</strong> Kursi tribun sudut atau baris depan
                bioskop sering tidak laku karena pembeli takut view-nya buruk.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" />
              <span>
                <strong>Proses Terpisah:</strong> Jika ingin cek view, user harus mencari video
                review di TikTok/IG secara manual lalu kembali ke aplikasi tiket lain — sering gagal
                checkout (drop-off).
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-6">
          <h2 className="text-base font-extrabold text-emerald-300">
            Solusi SeatView (Unique Value Proposition)
          </h2>
          <ul className="mt-4 space-y-3 text-xs text-slate-300">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong>Interactive 3D Seat POV:</strong> Setiap kursi terhubung ke koordinat 3D
                asli. Klik kursi → langsung lihat pandangan mata 360° ke lapangan atau layar.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong>View Score & Obstruction Transparency:</strong> Skor objektif (1–10), jarak
                meter pasti, sudut elevasi leher, serta fitur bandingkan 2 kursi sekaligus.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong>One-Click Instant Checkout:</strong> Begitu view dirasa cocok, user langsung
                pilih add-ons & bayar via QRIS/VA dalam 1 halaman tanpa pindah aplikasi.
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Revenue Model Cards */}
      <div>
        <h2 className="mb-4 text-lg font-extrabold text-white">
          4 Sumber Pendapatan (Revenue Streams)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: DollarSign,
              title: 'Convenience Fee',
              desc: 'Biaya layanan Rp 10.000 per tiket yang terjual lewat platform SeatView.',
              color: 'text-emerald-400',
            },
            {
              icon: Building2,
              title: 'B2B Venue SaaS',
              desc: 'Langganan 3D Digital Twin widget untuk website resmi klub bola & jaringan bioskop.',
              color: 'text-cyan-400',
            },
            {
              icon: Layers,
              title: 'Dynamic View Pricing',
              desc: 'Optimasi harga per kursi berdasarkan View Score agar margin venue naik.',
              color: 'text-amber-400',
            },
            {
              icon: ShieldCheck,
              title: 'Add-Ons & F&B Upsell',
              desc: 'Komisi penjualan Popcorn/Merchandise & proteksi tiket refundable saat checkout.',
              color: 'text-violet-400',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5"
              >
                <Icon className={`h-6 w-6 ${item.color}`} />
                <h3 className="mt-3 text-sm font-bold text-white">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Financial Simulator */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
              <BarChart3 className="h-5 w-5 text-emerald-400" />
              <span>Simulasi Proyeksi Pendapatan Bulanan</span>
            </h2>
            <p className="text-xs text-slate-400">
              Geser volume tiket dasar untuk melihat dampak fitur 3D View (+28% kenaikan konversi).
            </p>
          </div>
          <span className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-emerald-300">
            Baseline: {monthlyTickets.toLocaleString('id-ID')} tiket/bulan
          </span>
        </div>

        <input
          type="range"
          min={5000}
          max={100000}
          step={5000}
          value={monthlyTickets}
          onChange={(e) => setMonthlyTickets(Number(e.target.value))}
          className="mt-4 w-full accent-emerald-500"
        />

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <p className="text-xs text-slate-400">Tambahan Tiket Terjual (+28%)</p>
            <p className="mt-1 text-xl font-extrabold text-cyan-400">
              +{extraTickets.toLocaleString('id-ID')} tiket
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <p className="text-xs text-slate-400">Pendapatan Fee Platform</p>
            <p className="mt-1 text-xl font-extrabold text-emerald-400">
              {formatIDR(projectedFeeRevenue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <p className="text-xs text-slate-400">Total (+ {saasPartners} Partner B2B SaaS)</p>
            <p className="mt-1 text-xl font-extrabold text-amber-400">
              {formatIDR(projectedFeeRevenue + saasRevenue)}
            </p>
          </div>
        </div>
      </div>

      {/* Target Market */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <Trophy className="h-7 w-7 shrink-0 text-emerald-400" />
          <div>
            <h3 className="text-sm font-bold text-white">Pasar Sepak Bola & Konser</h3>
            <p className="mt-1 text-xs text-slate-400">
              Liga 1, Laga Timnas, hingga konser stadion berkapasitas 30.000–80.000 kursi dengan
              variasi sudut pandang & harga yang sangat lebar.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <Film className="h-7 w-7 shrink-0 text-sky-400" />
          <div>
            <h3 className="text-sm font-bold text-white">Pasar Bioskop Premium</h3>
            <p className="mt-1 text-xs text-slate-400">
              Studio IMAX, 4DX, Dolby Atmos, dan Premiere di mana pemilihan baris sangat memengaruhi
              kenyamanan leher & pengalaman audio-visual.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
