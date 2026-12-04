import type { ListingCondition, ListingType } from './types.ts';

export function validateName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 100) return null;
  return trimmed;
}

export function validateEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function validatePassword(raw: unknown, email?: string): string | null {
  if (typeof raw !== 'string') return null;
  const bytes = Buffer.byteLength(raw, 'utf8');
  if (bytes < 8 || bytes > 72) return null;
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) return null;
  if (email && raw.toLowerCase() === email.toLowerCase()) return null;
  return raw;
}

export function normalizePhone(raw: unknown): { valid: boolean; value?: string } {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { valid: true, value: undefined };
  }
  let cleaned = String(raw).replace(/[\s-]/g, '');
  if (cleaned.startsWith('+91')) cleaned = cleaned.slice(3);
  else if (cleaned.startsWith('0') && cleaned.length === 11) cleaned = cleaned.slice(1);
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    return { valid: false };
  }
  return { valid: true, value: `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}` };
}

export function validateEnrolment(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9/-]{4,40}$/.test(trimmed)) return null;
  return trimmed;
}

export function validateCourse(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 100) return null;
  return trimmed;
}

export function validateYearOfStudy(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 6) return null;
  return num;
}

export function validateGraduationYear(raw: unknown): number | null {
  const num = Number(raw);
  const currentYear = 2026;
  if (!Number.isInteger(num) || num < currentYear || num > currentYear + 6) return null;
  return num;
}

export function validateAdminReason(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 10 || trimmed.length > 255) return null;
  return trimmed;
}

export function validateOptionalReason(raw: unknown): string | undefined | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return undefined;
  const trimmed = String(raw).trim();
  if (trimmed.length > 255) return null;
  return trimmed;
}

export function isValidCondition(val: unknown): val is ListingCondition {
  return val === 'New' || val === 'Like New' || val === 'Good' || val === 'Fair';
}

export function isValidListingType(val: unknown): val is ListingType {
  return val === 'sell' || val === 'donate' || val === 'exchange';
}

export function isSafeInternalRoute(route: unknown): string {
  if (typeof route !== 'string') return '/dashboard';
  const trimmed = route.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.toLowerCase().includes('javascript:')) {
    return '/dashboard';
  }
  const allowedPrefixes = [
    '/home',
    '/browse',
    '/listings/',
    '/profile/',
    '/dashboard',
    '/add-listing',
    '/edit-listing/',
    '/verification',
    '/handovers/',
    '/favorites',
    '/admin',
  ];
  if (trimmed === '/' || allowedPrefixes.some((p) => trimmed.startsWith(p))) {
    return trimmed;
  }
  return '/dashboard';
}

export function validateImageDataOrUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  if (raw.startsWith('https://lh3.googleusercontent.com/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    const approxBytes = Math.ceil((raw.length * 3) / 4);
    return approxBytes <= 3.5 * 1024 * 1024;
  }
  return false;
}
