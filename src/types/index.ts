export type VenueType = 'stadium' | 'cinema';

export type SeatStatus = 'available' | 'sold' | 'selected';

export type ObstructionLevel = 'none' | 'mild' | 'partial';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SeatMetrics {
  viewScore: number; // 1.0 - 10.0
  distanceMeters: number;
  neckAngleDeg: number; // positive = looking up, negative = looking down
  obstruction: ObstructionLevel;
  obstructionLabel: string;
  sunOrGlareRisk: string;
  accessNote: string;
  highlights: string[];
}

export interface Seat {
  id: string;
  eventId: string;
  sectorId: string;
  sectorName: string;
  /** Numeric stadium section code (e.g. "205", "108") */
  sectionNumber?: string;
  /** Upper/lower bowl level label (e.g. "CLUB LEVEL", "LOWER BOWL") */
  levelLabel?: string;
  /** Stand area label (e.g. "AWAY CORNER", "NORTH MAIN") */
  areaLabel?: string;
  rowLabel: string;
  seatNumber: number;
  tierId: string;
  tierName: string;
  color: string;
  price: number;
  isAccessible?: boolean;
  isCouple?: boolean;
  /** Exact eye-level 3D coordinates in the Three.js scene */
  position3D: Vec3;
  /** Exact seat cushion base anchor on the concrete riser */
  seatBase3D?: Vec3;
  /** Unit horizontal vector the seat faces (inward toward pitch) */
  seatForward3D?: Vec3;
  /** Natural forward look-at target in the 3D scene */
  lookAt3D: Vec3;
  /** 2D layout position inside the sector/studio grid */
  mapRow: number;
  mapCol: number;
  metrics: SeatMetrics;
}

export interface SectorInfo {
  id: string;
  sectionNumber?: string;
  areaLabel?: string;
  levelLabel?: string;
  bayIndex?: number;
  bowlTier?: 'lower' | 'upper';
  name: string;
  shortName: string;
  tierId: string;
  tierName: string;
  description: string;
  price: number;
  color: string;
  gate: string;
  /** Polygon or box hint for stadium bowl UI */
  bowlPosition: 'north' | 'south' | 'east' | 'west' | 'skybox' | 'east-upper' | 'studio';
  rowCount: number;
  colsPerRow: number;
}

export interface AddonItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: 'fnb' | 'merch' | 'protection';
  venueType: VenueType | 'all';
}

export interface EventItem {
  id: string;
  title: string;
  subtitle: string;
  venueType: VenueType;
  venueName: string;
  /** Short bold uppercase sign shown on stadium roof marquee */
  stadiumSignName?: string;
  /** Scrolling LED ribbon text inside the stadium bowl */
  ribbonTicker?: string;
  currency?: 'IDR' | 'USD';
  city: string;
  dateLabel: string;
  timeLabel: string;
  gateOpenLabel: string;
  categoryBadge: string;
  posterGradient: string;
  minPrice: number;
  rating: number;
  reviewCount: number;
  /** Stadium specific or Cinema specific metadata */
  matchInfo?: {
    homeTeam: string;
    homeCode: string;
    homeColor: string;
    awayTeam: string;
    awayCode: string;
    awayColor: string;
    competition: string;
    defaultTimeOfDay: 'day' | 'night';
  };
  cinemaInfo?: {
    format: string;
    duration: string;
    ageRating: string;
    screenSize: string;
    soundSystem: string;
    screenType: 'imax' | 'dolby';
  };
  sectors: SectorInfo[];
  preSoldSeatSeeds: string[];
}

export type PaymentMethod = 'qris' | 'va_bca' | 'va_mandiri' | 'ewallet_gopay' | 'card';

export interface BookingOrder {
  bookingCode: string;
  eventId: string;
  eventTitle: string;
  venueName: string;
  venueType: VenueType;
  dateLabel: string;
  timeLabel: string;
  gate: string;
  seats: Seat[];
  addons: { item: AddonItem; qty: number }[];
  promoCode?: string;
  discountAmount: number;
  serviceFee: number;
  totalAmount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: PaymentMethod;
  status: 'paid';
  createdAt: string;
}
