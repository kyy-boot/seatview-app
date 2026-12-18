import { AddonItem, EventItem, Seat, SectorInfo } from '../types';
import {
  STADIUM_DIMS,
  STADIUM_SECTIONS,
  StadiumSectionDef,
  measureBowlArcLength,
  sampleBowlPoint,
} from './stadiumLayout';

export const ADDONS: AddonItem[] = [
  {
    id: 'addon-refund',
    name: 'Proteksi Tiket 100% Refundable',
    description: 'Bisa batal atau reschedule hingga H-1 jika berhalangan hadir.',
    price: 25000,
    category: 'protection',
    venueType: 'all',
  },
  {
    id: 'addon-scarf',
    name: 'Syal Official Matchday Edition',
    description: 'Ambil langsung di booth gate masuk stadion sebelum kick-off.',
    price: 125000,
    category: 'merch',
    venueType: 'stadium',
  },
  {
    id: 'addon-parking',
    name: 'Reserved VIP Parking Pass',
    description: 'Slot parkir khusus dekat pintu utama, bebas antre keluar.',
    price: 75000,
    category: 'fnb',
    venueType: 'stadium',
  },
  {
    id: 'addon-popcorn',
    name: 'Combo Caramel Popcorn + 2 Soft Drink',
    description: 'Ukuran Large, siap diambil di jalur ekspres tanpa antre kasir.',
    price: 85000,
    category: 'fnb',
    venueType: 'cinema',
  },
  {
    id: 'addon-nachos',
    name: 'Loaded Cheese Nachos + Iced Lemon Tea',
    description: 'Camilan hangat renyah dengan saus keju melimpah.',
    price: 68000,
    category: 'fnb',
    venueType: 'cinema',
  },
];

export const PROMO_CODES: Record<string, { discountType: 'percent' | 'flat'; value: number; label: string }> = {
  VIEWPERTAMA: { discountType: 'percent', value: 15, label: 'Diskon 15% Pengguna Baru' },
  HEMAT50: { discountType: 'flat', value: 50000, label: 'Potongan Langsung Rp 50.000' },
  NONTONASYIK: { discountType: 'percent', value: 10, label: 'Diskon 10% Semua Event' },
};

function buildStadiumSectors(
  priceMap: Record<StadiumSectionDef['priceTier'], number>
): SectorInfo[] {
  const tierColor: Record<StadiumSectionDef['priceTier'], string> = {
    club: '#f59e0b',
    prime: '#10b981',
    sideline: '#3b82f6',
    corner: '#06b6d4',
    end: '#8b5cf6',
  };
  const tierNames: Record<StadiumSectionDef['priceTier'], string> = {
    club: 'Club Level Prime',
    prime: 'Lower Bowl Prime',
    sideline: 'Sideline Tier',
    corner: 'Corner View',
    end: 'Goal End Terrace',
  };
  const tierIds: Record<StadiumSectionDef['priceTier'], string> = {
    club: 'vvip',
    prime: 'vip',
    sideline: 'cat1',
    corner: 'cat2',
    end: 'economy',
  };

  return STADIUM_SECTIONS.map((sec) => {
    const cfg = sec.tier === 'lower' ? STADIUM_DIMS.lowerTier : STADIUM_DIMS.upperTier;
    const bowlPos: SectorInfo['bowlPosition'] =
      sec.segment === 'north-side'
        ? sec.tier === 'upper'
          ? 'skybox'
          : 'west'
        : sec.segment === 'south-side'
        ? sec.tier === 'upper'
          ? 'east-upper'
          : 'east'
        : sec.segment === 'west-end' || sec.segment === 'nw-corner' || sec.segment === 'sw-corner'
        ? 'north'
        : 'south';

    return {
      id: sec.id,
      sectionNumber: sec.sectionNumber,
      areaLabel: sec.areaLabel,
      levelLabel: sec.levelLabel,
      bayIndex: sec.bayIndex,
      bowlTier: sec.tier,
      name: `Section ${sec.sectionNumber} — ${sec.fullLabel}`,
      shortName: `Sec ${sec.sectionNumber}`,
      tierId: tierIds[sec.priceTier],
      tierName: tierNames[sec.priceTier],
      description: `${sec.areaLabel} (${sec.levelLabel}) dengan sudut pandang terbuka ke seluruh lapangan.`,
      price: priceMap[sec.priceTier],
      color: tierColor[sec.priceTier],
      gate: `Gate ${sec.tier === 'upper' ? 'C' : 'L'}-${sec.bayIndex + 1}`,
      bowlPosition: bowlPos,
      rowCount: cfg.rows,
      colsPerRow: 18,
    };
  });
}

const STADIUM_SECTORS_GBK: SectorInfo[] = buildStadiumSectors({
  club: 2450000,
  prime: 1250000,
  sideline: 650000,
  corner: 450000,
  end: 300000,
});

const STADIUM_SECTORS_GBLA: SectorInfo[] = buildStadiumSectors({
  club: 1500000,
  prime: 800000,
  sideline: 425000,
  corner: 295000,
  end: 195000,
});

const STADIUM_SECTORS_VELMORA: SectorInfo[] = buildStadiumSectors({
  club: 350,
  prime: 295,
  sideline: 240,
  corner: 215,
  end: 180,
});

const CINEMA_SECTORS_IMAX: SectorInfo[] = [
  {
    id: 'imax-regular',
    name: 'IMAX Stadium Tier (Baris A–G)',
    shortName: 'Regular Tier',
    tierId: 'cat1',
    tierName: 'IMAX Regular',
    description: 'Kursi berundak curam khas IMAX. Baris A–C sangat dekat layar raksasa; D–G seimbang.',
    price: 95000,
    color: '#3b82f6',
    gate: 'Studio IMAX 1 — Pintu A',
    bowlPosition: 'studio',
    rowCount: 7,
    colsPerRow: 14,
  },
  {
    id: 'imax-sweetspot',
    name: 'IMAX Sweet Spot VIP (Baris H–J)',
    shortName: 'Sweet Spot VIP',
    tierId: 'vip',
    tierName: 'Sweet Spot VIP',
    description: 'Jarak pandang & sudut audio Dolby/IMAX paling optimal tanpa menengadah.',
    price: 135000,
    color: '#10b981',
    gate: 'Studio IMAX 1 — Pintu VIP',
    bowlPosition: 'studio',
    rowCount: 3,
    colsPerRow: 12,
  },
];

const CINEMA_SECTORS_DOLBY: SectorInfo[] = [
  {
    id: 'premiere-front',
    name: 'Dolby Atmos Deluxe (Baris A–E)',
    shortName: 'Deluxe Tier',
    tierId: 'cat1',
    tierName: 'Deluxe',
    description: 'Kursi kulit ergonomis dengan tata suara 360° Dolby Atmos.',
    price: 110000,
    color: '#3b82f6',
    gate: 'Studio Premiere 2 — Pintu Utama',
    bowlPosition: 'studio',
    rowCount: 5,
    colsPerRow: 10,
  },
  {
    id: 'premiere-recliner',
    name: 'Premiere Plush Recliner (Baris F–H)',
    shortName: 'Plush Recliner',
    tierId: 'vvip',
    tierName: 'Premiere Recliner',
    description: 'Kursi recliner elektrik super lebar dengan selimut, meja mini, dan posisi pandangan ideal.',
    price: 195000,
    color: '#f59e0b',
    gate: 'Premiere Lounge — Pintu VIP',
    bowlPosition: 'studio',
    rowCount: 3,
    colsPerRow: 8,
  },
];

export const EVENTS: EventItem[] = [
  {
    id: 'velmora-first-division',
    title: 'Velmora City vs Northbridge FC',
    subtitle: 'First Division Matchday 24 — Night Lights Showcase',
    venueType: 'stadium',
    venueName: 'Velmora Park',
    stadiumSignName: 'VELMORA PARK',
    ribbonTicker: 'VELMORA CITY  •  FIRST DIVISION  •  MATCHDAY 24  •  VELMORA PARK  •  ',
    currency: 'USD',
    city: 'Velmora District',
    dateLabel: 'Saturday, 19 Dec 2026',
    timeLabel: '20:00 Local',
    gateOpenLabel: 'Gates open 18:00',
    categoryBadge: 'First Division Night Match',
    posterGradient: 'from-emerald-600/35 via-slate-900 to-cyan-700/30',
    minPrice: 180,
    rating: 4.9,
    reviewCount: 2410,
    matchInfo: {
      homeTeam: 'Velmora City',
      homeCode: 'VLM',
      homeColor: '#10b981',
      awayTeam: 'Northbridge FC',
      awayCode: 'NBR',
      awayColor: '#e2e8f0',
      competition: 'FIRST DIVISION',
      defaultTimeOfDay: 'night',
    },
    sectors: STADIUM_SECTORS_VELMORA,
    preSoldSeatSeeds: [
      'vip-barat-A-6', 'vip-barat-A-7', 'vip-barat-B-7', 'vip-barat-B-8', 'vip-barat-C-6', 'vip-barat-C-7',
      'skybox-A-4', 'skybox-A-5', 'timur-bawah-B-7', 'timur-bawah-C-6', 'utara-B-5', 'selatan-B-6',
    ],
  },
  {
    id: 'timnas-vs-japan',
    title: 'Timnas Indonesia vs Jepang',
    subtitle: 'Kualifikasi Piala Dunia 2026 — Babak Ketiga Zona Asia',
    venueType: 'stadium',
    venueName: 'Stadion Utama Gelora Bung Karno',
    stadiumSignName: 'GELORA BUNG KARNO',
    ribbonTicker: 'TIMNAS INDONESIA  •  FIFA WORLD CUP QUALIFIERS  •  SUGBK JAKARTA  •  ',
    currency: 'IDR',
    city: 'Jakarta Pusat',
    dateLabel: 'Sabtu, 19 Desember 2026',
    timeLabel: '19:30 WIB',
    gateOpenLabel: 'Gate dibuka 16:30 WIB',
    categoryBadge: 'Big Match Internasional',
    posterGradient: 'from-red-600/30 via-slate-900 to-blue-700/30',
    minPrice: 300000,
    rating: 4.9,
    reviewCount: 1842,
    matchInfo: {
      homeTeam: 'Indonesia',
      homeCode: 'IDN',
      homeColor: '#dc2626',
      awayTeam: 'Jepang',
      awayCode: 'JPN',
      awayColor: '#1d4ed8',
      competition: 'FIFA World Cup Qualifiers',
      defaultTimeOfDay: 'night',
    },
    sectors: STADIUM_SECTORS_GBK,
    preSoldSeatSeeds: [
      'vip-barat-A-6', 'vip-barat-A-7', 'vip-barat-B-7', 'vip-barat-B-8', 'vip-barat-C-5', 'vip-barat-C-6',
      'vip-barat-C-7', 'vip-barat-C-8', 'vip-barat-D-7', 'vip-barat-D-8',
      'skybox-A-4', 'skybox-A-5', 'skybox-A-6',
      'timur-bawah-B-7', 'timur-bawah-B-8', 'timur-bawah-C-6', 'timur-bawah-C-7', 'timur-bawah-C-8',
      'utara-B-5', 'utara-B-6', 'utara-C-6', 'utara-C-7',
      'selatan-A-6', 'selatan-B-5', 'selatan-B-6',
    ],
  },
  {
    id: 'persib-vs-persija',
    title: 'Persib Bandung vs Persija Jakarta',
    subtitle: 'Liga 1 Indonesia — Duel Klasik Penuh Gengsi',
    venueType: 'stadium',
    venueName: 'Stadion Gelora Bandung Lautan Api',
    stadiumSignName: 'GBLA STADIUM',
    ribbonTicker: 'PERSIB BANDUNG VS PERSIJA  •  LIGA 1 DERBY  •  GBLA BANDUNG  •  ',
    currency: 'IDR',
    city: 'Bandung',
    dateLabel: 'Minggu, 27 Desember 2026',
    timeLabel: '15:30 WIB',
    gateOpenLabel: 'Gate dibuka 13:00 WIB',
    categoryBadge: 'Liga 1 Derby',
    posterGradient: 'from-blue-600/30 via-slate-900 to-orange-600/30',
    minPrice: 195000,
    rating: 4.8,
    reviewCount: 964,
    matchInfo: {
      homeTeam: 'Persib',
      homeCode: 'PSB',
      homeColor: '#2563eb',
      awayTeam: 'Persija',
      awayCode: 'PSJ',
      awayColor: '#ea580c',
      competition: 'BRI Liga 1 Indonesia',
      defaultTimeOfDay: 'day',
    },
    sectors: STADIUM_SECTORS_GBLA,
    preSoldSeatSeeds: [
      'vip-barat-B-6', 'vip-barat-B-7', 'vip-barat-C-7', 'vip-barat-C-8',
      'timur-bawah-C-5', 'timur-bawah-C-6', 'utara-A-5', 'utara-A-6', 'selatan-B-6',
    ],
  },
  {
    id: 'avengers-imax',
    title: 'Avengers: Doomsday (IMAX Laser 3D)',
    subtitle: 'Layar Raksasa 22m + 12-Channel Precision Audio',
    venueType: 'cinema',
    venueName: 'Grand Indonesia IMAX Studio 1',
    city: 'Jakarta Pusat',
    dateLabel: 'Sabtu, 19 Desember 2026',
    timeLabel: '20:15 WIB',
    gateOpenLabel: 'Pintu studio dibuka 19:55 WIB',
    categoryBadge: 'IMAX Laser',
    posterGradient: 'from-indigo-600/30 via-slate-900 to-emerald-600/30',
    minPrice: 95000,
    rating: 4.9,
    reviewCount: 720,
    cinemaInfo: {
      format: 'IMAX with Laser 3D',
      duration: '2j 48m',
      ageRating: 'R13+',
      screenSize: '22m × 12m Curved',
      soundSystem: 'IMAX 12-Channel Immersive',
      screenType: 'imax',
    },
    sectors: CINEMA_SECTORS_IMAX,
    preSoldSeatSeeds: [
      'imax-sweetspot-H-5', 'imax-sweetspot-H-6', 'imax-sweetspot-H-7', 'imax-sweetspot-H-8',
      'imax-sweetspot-I-6', 'imax-sweetspot-I-7',
      'imax-regular-F-6', 'imax-regular-F-7', 'imax-regular-F-8', 'imax-regular-G-7', 'imax-regular-G-8',
    ],
  },
  {
    id: 'dune-dolby',
    title: 'Dune: Messiah (Dolby Atmos Premiere)',
    subtitle: 'Kursi Recliner Mewah + Layar 4K Dual Laser',
    venueType: 'cinema',
    venueName: 'Plaza Senayan Premiere Studio 2',
    city: 'Jakarta Selatan',
    dateLabel: 'Minggu, 20 Desember 2026',
    timeLabel: '19:00 WIB',
    gateOpenLabel: 'Lounge akses dibuka 18:15 WIB',
    categoryBadge: 'Dolby Premiere',
    posterGradient: 'from-amber-600/30 via-slate-900 to-stone-800/40',
    minPrice: 110000,
    rating: 4.9,
    reviewCount: 412,
    cinemaInfo: {
      format: 'Dolby Atmos 4K Laser',
      duration: '2j 55m',
      ageRating: 'R13+',
      screenSize: '16m × 8.5m',
      soundSystem: 'Dolby Atmos 64-Speaker Array',
      screenType: 'dolby',
    },
    sectors: CINEMA_SECTORS_DOLBY,
    preSoldSeatSeeds: [
      'premiere-recliner-F-4', 'premiere-recliner-F-5', 'premiere-recliner-G-4', 'premiere-recliner-G-5',
      'premiere-front-D-5', 'premiere-front-D-6',
    ],
  },
];

const ROW_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SEAT_CACHE = new Map<string, Seat[]>();

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic realistic sold-seat clusters for stadium events (~22% sold in natural groups of 2-5 seats),
 * merged cleanly with event.preSoldSeatSeeds and live user bookings.
 */
export function buildDefaultSoldSeatIds(event: EventItem, seats: Seat[]): Set<string> {
  const sold = new Set<string>(event.preSoldSeatSeeds);
  if (event.venueType !== 'stadium') return sold;

  const eventSeed = hashString(event.id);
  const bySectionRow = new Map<string, Seat[]>();
  for (const s of seats) {
    const key = `${s.sectorId}-${s.mapRow}`;
    let arr = bySectionRow.get(key);
    if (!arr) {
      arr = [];
      bySectionRow.set(key, arr);
    }
    arr.push(s);
  }

  bySectionRow.forEach((rowSeats, key) => {
    let seed = (eventSeed ^ hashString(key)) >>> 0;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const count = rowSeats.length;
    // Create 1-3 realistic sold seat clusters per row
    const clusters = nextRand() < 0.35 ? 1 : nextRand() < 0.8 ? 2 : 3;
    for (let cl = 0; cl < clusters; cl++) {
      const start = Math.floor(nextRand() * count);
      const len = 1 + Math.floor(nextRand() * 3.2);
      for (let i = start; i < Math.min(count, start + len); i++) {
        if (nextRand() < 0.72) {
          sold.add(rowSeats[i].id);
        }
      }
    }
  });

  return sold;
}

export function generateSeatsForEvent(event: EventItem): Seat[] {
  const cached = SEAT_CACHE.get(event.id);
  if (cached) return cached;

  const seats: Seat[] = [];

  if (event.venueType === 'stadium') {
    const sectorById = new Map(event.sectors.map((s) => [s.id, s]));
    const SEAT_PITCH = 1.48; // crisp individual seat readability across ~5,200 seats
    const AISLE_MARGIN = 1.28; // keeps all 16 radial concrete stair aisles clear

    for (const secDef of STADIUM_SECTIONS) {
      const sector = sectorById.get(secDef.id);
      if (!sector) continue;

      const tierCfg = secDef.tier === 'lower' ? STADIUM_DIMS.lowerTier : STADIUM_DIMS.upperTier;

      for (let r = 0; r < tierCfg.rows; r++) {
        const rowLabel = String(r + 1); // Numeric rows 1..14 / 1..10 (matches Velmora Park "ROW 6 • SEAT 36")
        const dRow = tierCfg.startOffset + (r + 0.5) * tierCfg.stepDepth;
        const treadY = tierCfg.startY + (r + 1) * tierCfg.stepHeight;
        const eyeY = treadY + 1.08;

        const arcLen = measureBowlArcLength(secDef.tStart, secDef.tEnd, dRow, 10);
        const usableLen = Math.max(4.0, arcLen - AISLE_MARGIN * 2);
        const cols = Math.max(8, Math.floor(usableLen / SEAT_PITCH));
        const marginFrac = Math.min(0.18, AISLE_MARGIN / Math.max(arcLen, 1));
        const tSpan = secDef.tEnd - secDef.tStart;
        const tLo = secDef.tStart + tSpan * marginFrac;
        const tHi = secDef.tEnd - tSpan * marginFrac;

        for (let c = 0; c < cols; c++) {
          const seatNumber = c + 1;
          const id = `${secDef.id}-R${rowLabel}-S${seatNumber}`;
          const frac = cols > 1 ? c / (cols - 1) : 0.5;
          const tSeat = tLo + (tHi - tLo) * frac;
          const pt = sampleBowlPoint(tSeat, dRow);

          // Natural gaze toward center of pitch (slightly pulled toward near half for behind-goal ends)
          const lookX =
            secDef.segment === 'east-end'
              ? 14
              : secDef.segment === 'west-end'
              ? -14
              : pt.x * 0.14;
          const lookY = 1.25;
          const lookZ = pt.z * 0.1;

          const dist = Math.round(Math.hypot(pt.x, pt.z));
          const horizDist = Math.hypot(pt.x - lookX, pt.z - lookZ);
          const neckAngleDeg = -Math.round((Math.atan2(eyeY - lookY, horizDist) * 180) / Math.PI);

          const isCenterline = Math.abs(pt.x) < 22 && (secDef.segment === 'north-side' || secDef.segment === 'south-side');
          const alignBonus = isCenterline ? 0.9 : secDef.segment.endsWith('-corner') ? 0.25 : -0.35;
          const elevBonus = eyeY >= 6.5 && eyeY <= 17.5 ? 0.65 : eyeY < 4.0 ? -0.35 : 0.25;
          const rawScore = 8.6 + alignBonus + elevBonus - Math.max(0, (dist - 62) * 0.03);
          const viewScore = Math.max(6.4, Math.min(9.9, Number(rawScore.toFixed(1))));

          const isFrontRow = r === 0;
          const obstruction: Seat['metrics']['obstruction'] = isFrontRow ? 'mild' : 'none';
          const obstructionLabel = isFrontRow
            ? 'Front Row — Pagar kaca tipis di bagian bawah frame'
            : '100% Clear Unobstructed View';

          const highlights: string[] = [];
          if (viewScore >= 9.0) highlights.push('Premium Sightline');
          if (secDef.tier === 'upper') highlights.push('Club Level Panoramic View');
          if (secDef.tier === 'lower' && r <= 4) highlights.push('Pitchside Proximity');
          if (isCenterline) highlights.push('Halfway Line Alignment');
          if (secDef.segment.endsWith('-corner')) highlights.push('Sweeping Corner Angle');

          seats.push({
            id,
            eventId: event.id,
            sectorId: sector.id,
            sectorName: sector.name,
            sectionNumber: secDef.sectionNumber,
            levelLabel: secDef.levelLabel,
            areaLabel: secDef.areaLabel,
            rowLabel,
            seatNumber,
            tierId: sector.tierId,
            tierName: sector.tierName,
            color: sector.color,
            price: sector.price,
            position3D: { x: pt.x, y: eyeY, z: pt.z },
            seatBase3D: { x: pt.x, y: treadY, z: pt.z },
            seatForward3D: { x: -pt.nx, y: 0, z: -pt.nz },
            lookAt3D: { x: lookX, y: lookY, z: lookZ },
            mapRow: r,
            mapCol: c,
            metrics: {
              viewScore,
              distanceMeters: dist,
              neckAngleDeg,
              obstruction,
              obstructionLabel,
              sunOrGlareRisk:
                event.matchInfo?.defaultTimeOfDay === 'day'
                  ? 'Kanopi atap penuh — teduh dari silau langsung'
                  : 'Pertandingan malam dengan pencahayaan floodlight merata',
              accessNote: `${sector.gate} • Sec ${secDef.sectionNumber} Row ${rowLabel}`,
              highlights,
            },
          });
        }
      }
    }
  } else {
    // Cinema studio layout: continuous rows A..J (or A..H) across sectors
    let globalRowIndex = 0;
    const isImax = event.cinemaInfo?.screenType === 'imax';
    const screenZ = isImax ? -12.5 : -11.0;
    const screenCenterY = isImax ? 7.2 : 5.4;

    for (const sector of event.sectors) {
      for (let r = 0; r < sector.rowCount; r++) {
        const rowLabel = ROW_LETTERS[globalRowIndex];
        const rowZ = (isImax ? -5.8 : -4.8) + globalRowIndex * 1.75;
        const rowY = 1.35 + globalRowIndex * (isImax ? 0.68 : 0.56);

        for (let c = 0; c < sector.colsPerRow; c++) {
          const seatNumber = c + 1;
          const id = `${sector.id}-${rowLabel}-${seatNumber}`;
          const centerOffset = c - (sector.colsPerRow - 1) / 2;
          // Add slight center aisle gap visual offset
          const aisleGap = Math.abs(centerOffset) > 0 ? Math.sign(centerOffset) * 0.25 : 0;
          const x = centerOffset * (sector.tierId === 'vvip' ? 1.45 : 1.08) + aisleGap;

          const distToScreen = Number(Math.hypot(x, rowZ - screenZ).toFixed(1));
          const dy = screenCenterY - rowY;
          const dz = Math.abs(rowZ - screenZ);
          const neckAngleDeg = Math.round((Math.atan2(dy, dz) * 180) / Math.PI);
          const horizAngleDeg = Math.abs(Math.round((Math.atan2(x, dz) * 180) / Math.PI));

          // Optimal cinema seat: neckAngle between 0 and 15 deg, horizAngle <= 12 deg, row not too close
          const neckPenalty = Math.max(0, Math.abs(neckAngleDeg - 6) * 0.12);
          const sidePenalty = horizAngleDeg * 0.08;
          const rawScore = 9.8 - neckPenalty - sidePenalty;
          const viewScore = Math.max(5.5, Math.min(9.9, Number(rawScore.toFixed(1))));

          let obstruction: Seat['metrics']['obstruction'] = 'none';
          let obstructionLabel = 'Bebas Halangan (Layar Penuh)';
          if (globalRowIndex <= 1) {
            obstruction = 'partial';
            obstructionLabel = 'Sangat Dekat Layar — Kepala Mendongak Tinggi';
          } else if (horizAngleDeg > 22) {
            obstruction = 'mild';
            obstructionLabel = 'Posisi Pinggir — Perspektif Layar Agak Miring';
          }

          const highlights: string[] = [];
          if (viewScore >= 9.0) highlights.push('Sweet Spot Audio & Visual');
          if (sector.tierId === 'vvip') highlights.push('Kursi Recliner Elektrik + Selimut');
          if (Math.abs(centerOffset) <= 1.5) highlights.push('Tepat Tengah Layar');
          if (globalRowIndex <= 1) highlights.push('Sensasi Layar Penuh Ekstrem');
          if (c === 0 || c === sector.colsPerRow - 1) highlights.push('Akses Lorong Cepat');

          seats.push({
            id,
            eventId: event.id,
            sectorId: sector.id,
            sectorName: sector.name,
            rowLabel,
            seatNumber,
            tierId: sector.tierId,
            tierName: sector.tierName,
            color: sector.color,
            price: sector.price,
            isCouple: sector.tierId === 'vvip',
            position3D: { x, y: rowY, z: rowZ },
            lookAt3D: { x: x * 0.18, y: screenCenterY, z: screenZ },
            mapRow: globalRowIndex,
            mapCol: c,
            metrics: {
              viewScore,
              distanceMeters: distToScreen,
              neckAngleDeg,
              obstruction,
              obstructionLabel,
              sunOrGlareRisk:
                horizAngleDeg > 20
                  ? 'Sudut pantulan layar sedikit miring dari sisi samping'
                  : 'Kontras & kecerahan layar optimal 100%',
              accessNote: `${sector.gate} • Baris ${rowLabel} No. ${seatNumber}`,
              highlights,
            },
          });
        }
        globalRowIndex++;
      }
    }
  }

  SEAT_CACHE.set(event.id, seats);
  return seats;
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatEventPrice(amount: number, currency: 'IDR' | 'USD' = 'IDR'): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US')}`;
  }
  return formatIDR(amount);
}
