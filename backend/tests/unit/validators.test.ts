import { describe, expect, it } from 'vitest';
import { sanitizeNoSqlKeys } from '../../src/middlewares/validate.ts';
import { inspectAndReencodeDataUrl } from '../../src/utils/imageProcessor.ts';
import {
  isSafeInternalRoute,
  normalizePhone,
  validateAdminReason,
  validatePassword,
} from '../../src/validators/schemas.ts';

describe('Validators & Security Helpers', () => {
  it('normalizes Indian mobile numbers and rejects invalid ones', () => {
    expect(normalizePhone('')).toEqual({ valid: true, value: undefined });
    expect(normalizePhone('+91 98201-44510')).toEqual({
      valid: true,
      value: '+91 98201 44510',
    });
    expect(normalizePhone('09820144510')).toEqual({
      valid: true,
      value: '+91 98201 44510',
    });
    expect(normalizePhone('1234567890')).toEqual({ valid: false });
  });

  it('enforces password complexity and difference from email', () => {
    expect(validatePassword('Campus2026', 'asha@met.edu')).toBe('Campus2026');
    expect(validatePassword('short1', 'asha@met.edu')).toBeNull();
    expect(validatePassword('onlyletters', 'asha@met.edu')).toBeNull();
    expect(validatePassword('Asha1234@met.edu', 'asha1234@met.edu')).toBeNull();
  });

  it('rejects unsafe external or script redirect paths', () => {
    expect(isSafeInternalRoute('/dashboard')).toBe('/dashboard');
    expect(isSafeInternalRoute('/listings/lst-1')).toBe('/listings/lst-1');
    expect(isSafeInternalRoute('https://evil.example.com')).toBe('/dashboard');
    expect(isSafeInternalRoute('//evil.example.com')).toBe('/dashboard');
    expect(isSafeInternalRoute('javascript:alert(1)')).toBe('/dashboard');
  });

  it('enforces admin mandatory reason bounds (10–255 chars)', () => {
    expect(validateAdminReason('short')).toBeNull();
    expect(validateAdminReason('Valid moderation reason.')).toBe('Valid moderation reason.');
    expect(validateAdminReason('a'.repeat(256))).toBeNull();
  });

  it('strips MongoDB operator keys from untrusted payloads', () => {
    const cleaned = sanitizeNoSqlKeys({
      email: 'a@b.com',
      $where: '1==1',
      nested: { $ne: null, 'a.b': 1, safe: 'ok' },
    }) as Record<string, unknown>;
    expect(cleaned).toEqual({ email: 'a@b.com', nested: { safe: 'ok' } });
  });

  it('rejects spoofed image content even with image/png header', async () => {
    const fakeBase64 = Buffer.from('not-actually-a-png-file').toString('base64');
    await expect(
      inspectAndReencodeDataUrl(`data:image/png;base64,${fakeBase64}`, 2 * 1024 * 1024)
    ).rejects.toThrow(/does not match|corrupt|valid/i);
  });
});
