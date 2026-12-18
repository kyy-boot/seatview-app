# SeatView — 3D Seat-View Ticketing Platform (Stadion & Bioskop)

**Lihat View Aslinya, Baru Bayar Kursinya.**

SeatView adalah aplikasi pemesanan tiket pertandingan sepak bola (stadion) dan bioskop yang dilengkapi **simulasi sudut pandang 3D real-time (Three.js)** dari setiap koordinat kursi, analisis kualitas pandangan, perbandingan antar kursi, serta pembayaran instan hingga penerbitan E-Ticket QR.

## Fitur Utama

1. **Katalog Event Stadion & Bioskop**
   - Filter kategori (Pertandingan Bola & Bioskop Premium) dan pencarian event.
2. **Simulasi POV 3D Real-Time (Three.js)**
   - Kamera 3D otomatis berpindah ke posisi mata penonton di kursi yang diklik.
   - Drag layar untuk menoleh **360°** (kiri, kanan, atas, bawah), zoom fokus lapangan/layar, dan reset pandangan.
   - **Stadion:** Animasi pemain & bola di lapangan, papan skor live, pagar pembatas depan, serta toggle **Malam (Lampu Sorot)** vs **Siang**.
   - **Bioskop:** Layar IMAX melengkung / Dolby Atmos dengan animasi pemutaran film, proyektor cahaya, serta toggle **Film Diputar (Gelap)** vs **Lampu Nyala**.
3. **Peta Kursi Interaktif & Perbandingan View**
   - **Stadion:** Skema zona tribun klik-langsung (*VVIP Skybox*, *VIP Barat*, *Timur Bawah*, *Timur Atas*, *Utara*, *Selatan*).
   - **Bioskop:** Denah baris A–J lengkap dengan lorong tengah dan posisi layar.
   - **View Analytics & Compare Mode:** Skor pandangan (1–10), jarak meter pasti, sudut elevasi leher, status halangan, tombol *Cari View Terbaik*, dan bandingkan 2 kursi.
4. **Checkout & Pembayaran Instan**
   - Tambahan add-ons (Popcorn/Nachos, Syal Matchday, VIP Parking, Proteksi Tiket Refundable).
   - Kode promo (`VIEWPERTAMA`, `HEMAT50`, `NONTONASYIK`).
   - Simulasi QRIS, Virtual Account, E-Wallet, dan Kartu Kredit.
5. **E-Ticket Digital & Persistensi Kursi**
   - Kursi yang sudah dibeli otomatis terkunci sebagai **Terjual**.
   - E-Ticket dilengkapi QR Code unik dan tombol cetak/simpan PDF.
6. **Dashboard Ide Bisnis & Pitch**
   - Ringkasan masalah vs solusi, 4 sumber pendapatan (*revenue streams*), dan kalkulator proyeksi pendapatan bulanan.

## Cara Menjalankan

```bash
# 1. Install dependencies
npm install

# 2. Jalankan mode development (Frontend Vite)
npm run dev

# 3. (Opsional) Jalankan backend API persistence di port 3001
npm run server

# 4. Build produksi & jalankan full-stack lewat satu server
npm run build
npm run server
```
