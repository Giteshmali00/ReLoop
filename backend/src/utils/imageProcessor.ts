import sharp from 'sharp';
import { AppError } from './appError.ts';

export type AllowedImageFormat = 'jpeg' | 'png' | 'webp';

export interface ProcessedImage {
  buffer: Buffer;
  format: AllowedImageFormat;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
}

const MAX_DIMENSION = 4000;
const ALLOWED_PILOT_HOSTS = ['https://lh3.googleusercontent.com/'];

function detectMagicFormat(buf: Buffer): AllowedImageFormat | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export function isAllowedExternalPilotImageUrl(raw: string): boolean {
  return ALLOWED_PILOT_HOSTS.some((prefix) => raw.startsWith(prefix));
}

export function isLocalPublicMediaUrl(raw: string): boolean {
  return /^\/api\/v1\/media\/public\/[a-z0-9-]+\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(raw);
}

/**
 * Validates binary magic bytes, byte size, pixel dimensions, and re-encodes
 * via sharp to strip EXIF/metadata and neutralize polyglot payloads.
 */
export async function inspectAndReencodeDataUrl(
  rawDataUrl: string,
  maxBytes: number,
  fieldLabel = 'Image'
): Promise<ProcessedImage> {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(rawDataUrl);
  if (!match) {
    throw AppError.badRequest(
      `${fieldLabel} must be a valid JPEG, PNG, or WebP image.`,
      [{ field: fieldLabel, message: 'Unsupported image encoding' }]
    );
  }

  const rawBuffer = Buffer.from(match[2], 'base64');
  if (rawBuffer.length === 0 || rawBuffer.length > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw AppError.badRequest(
      `${fieldLabel} must be ${maxMb} MB or smaller.`,
      [{ field: fieldLabel, message: `Exceeds ${maxMb} MB limit` }]
    );
  }

  const detected = detectMagicFormat(rawBuffer);
  if (!detected) {
    throw AppError.badRequest(
      `${fieldLabel} content does not match an allowed JPEG, PNG, or WebP file.`,
      [{ field: fieldLabel, message: 'Spoofed or corrupt image signature' }]
    );
  }

  try {
    const pipeline = sharp(rawBuffer, { failOn: 'error', limitInputPixels: MAX_DIMENSION * MAX_DIMENSION });
    const meta = await pipeline.metadata();
    if (!meta.width || !meta.height || meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION) {
      throw AppError.badRequest(
        `${fieldLabel} dimensions must not exceed ${MAX_DIMENSION}x${MAX_DIMENSION} pixels.`
      );
    }

    let outputBuffer: Buffer;
    let extension = 'jpg';
    let mimeType = 'image/jpeg';

    if (detected === 'png') {
      outputBuffer = await pipeline.rotate().png({ compressionLevel: 8 }).toBuffer();
      extension = 'png';
      mimeType = 'image/png';
    } else if (detected === 'webp') {
      outputBuffer = await pipeline.rotate().webp({ quality: 85 }).toBuffer();
      extension = 'webp';
      mimeType = 'image/webp';
    } else {
      outputBuffer = await pipeline.rotate().jpeg({ quality: 85, mozjpeg: true }).toBuffer();
      extension = 'jpg';
      mimeType = 'image/jpeg';
    }

    return {
      buffer: outputBuffer,
      format: detected,
      mimeType,
      extension,
      width: meta.width,
      height: meta.height,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw AppError.badRequest(
      `${fieldLabel} could not be processed as a valid JPEG, PNG, or WebP image.`
    );
  }
}
