import { BookingOrder } from '../types';

const STORAGE_KEY = 'seatview_bookings_v1';

function readLocalBookings(): BookingOrder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as BookingOrder[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBookings(bookings: BookingOrder[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchBookings(): Promise<BookingOrder[]> {
  try {
    const res = await fetch('/api/bookings');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.bookings)) {
        writeLocalBookings(data.bookings);
        return data.bookings;
      }
    }
  } catch {
    // Fallback to localStorage when standalone frontend is used
  }
  return readLocalBookings();
}

export async function createBooking(order: BookingOrder): Promise<BookingOrder> {
  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });
    if (res.ok) {
      const data = await res.json();
      const existing = readLocalBookings();
      writeLocalBookings([order, ...existing.filter((b) => b.bookingCode !== order.bookingCode)]);
      return data.booking || order;
    }
    if (res.status === 409) {
      const errData = await res.json();
      throw new Error(errData.error || 'Kursi sudah terpesan.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Kursi')) {
      throw err;
    }
    // Network / no backend fallback -> persist locally
  }
  const existing = readLocalBookings();
  writeLocalBookings([order, ...existing]);
  return order;
}

export async function resetDemoBookings(): Promise<void> {
  try {
    await fetch('/api/bookings/reset', { method: 'DELETE' });
  } catch {
    // Ignore
  }
  writeLocalBookings([]);
}
