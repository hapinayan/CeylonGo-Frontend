import { Injectable, signal } from '@angular/core';
import { CheckedRentalDates } from './rental-date-picker';
import { RentalDates } from './rental-dates';

export interface StoredRentalSelection {
  listingId: number;
  vehicleCategory: string;
  dates: RentalDates;
  days: number;
  hours: number;
  quantity: number;
  totalPrice?: string;
  rate?: string;
  availableQuantity?: number;
  requiresDrivingLicense?: boolean;
  savedAt: number;
}

const STORAGE_PREFIX = 'ceylongo.rental.selection.';

function isValidIso(value: string | undefined): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));
}

export function sanitizeRentalSpecifications(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split('|')) {
    const clean = part.trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function sanitizeRentalRequirements(raw: string | null | undefined, isMotorized: boolean): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  const parts = raw
    .trim()
    .split(/(?<=[.!?])\s+|\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (!isMotorized) {
      const isNoLicense = lower.includes('no motorized driving licen') || lower.includes('no driving licen');
      const isMotoLicense =
        lower.includes('motorcycle') ||
        lower.includes('motorbike') ||
        lower.includes('original license at pickup') ||
        lower.includes('original driving license at pickup') ||
        (lower.includes('driving licen') && !isNoLicense);
      if (isMotoLicense && !isNoLicense) {
        continue;
      }
    }
    const key = lower.replace(/\.+$/, '');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(part);
    }
  }
  return out;
}

@Injectable({ providedIn: 'root' })
export class RentalBookingStateService {
  readonly redirectNotice = signal('');

  setRedirectNotice(message: string): void {
    this.redirectNotice.set(message);
  }

  consumeRedirectNotice(): string {
    const msg = this.redirectNotice();
    if (msg) this.redirectNotice.set('');
    return msg;
  }

  saveSelection(
    listingId: number,
    vehicleCategory: string,
    checked: CheckedRentalDates,
  ): void {
    if (typeof sessionStorage === 'undefined') return;
    const payload: StoredRentalSelection = {
      listingId,
      vehicleCategory,
      dates: checked.dates,
      days: checked.days,
      hours: checked.hours,
      quantity: Math.max(1, checked.quantity ?? 1),
      totalPrice: checked.totalPrice,
      rate: checked.rate,
      availableQuantity: checked.availableQuantity,
      requiresDrivingLicense: checked.requiresDrivingLicense,
      savedAt: Date.now(),
    };
    try {
      sessionStorage.setItem(STORAGE_PREFIX + listingId, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  loadSelection(listingId: number, now = Date.now()): CheckedRentalDates | null {
    if (typeof sessionStorage === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(STORAGE_PREFIX + listingId);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredRentalSelection>;
      if (
        parsed.listingId !== listingId ||
        !parsed.dates ||
        !isValidIso(parsed.dates.pickup_at) ||
        !isValidIso(parsed.dates.return_at) ||
        typeof parsed.days !== 'number' ||
        parsed.days <= 0
      ) {
        this.clearSelection(listingId);
        return null;
      }
      const start = Date.parse(parsed.dates.pickup_at);
      const end = Date.parse(parsed.dates.return_at);
      if (start <= now || end <= start) {
        this.clearSelection(listingId);
        return null;
      }
      return {
        dates: parsed.dates,
        days: parsed.days,
        hours: typeof parsed.hours === 'number' && parsed.hours > 0 ? parsed.hours : parsed.days * 24,
        quantity: typeof parsed.quantity === 'number' && parsed.quantity >= 1 ? parsed.quantity : 1,
        totalPrice: parsed.totalPrice,
        rate: parsed.rate,
        availableQuantity: parsed.availableQuantity,
        requiresDrivingLicense: parsed.requiresDrivingLicense,
      };
    } catch {
      this.clearSelection(listingId);
      return null;
    }
  }

  clearSelection(listingId: number): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.removeItem(STORAGE_PREFIX + listingId);
    } catch {
      // Ignore storage errors
    }
  }
}
