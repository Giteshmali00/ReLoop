import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.ts';

export type StorageDomain = 'private' | 'public';

export interface StoredObject {
  key: string;
  publicUrl?: string;
}

export interface StorageAdapter {
  putObject(
    domain: StorageDomain,
    tenantId: string,
    extension: string,
    buffer: Buffer
  ): Promise<StoredObject>;
  getPrivateObjectAsDataUrl(key: string, mimeType?: string): Promise<string | null>;
  getPublicObjectBuffer(tenantId: string, filename: string): Promise<{ buffer: Buffer; mimeType: string } | null>;
  deleteObject(domain: StorageDomain, key: string): Promise<void>;
}

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function assertSafeSegment(segment: string): void {
  if (!/^[a-zA-Z0-9._-]+$/.test(segment) || segment.includes('..')) {
    throw new Error('Unsafe storage path segment');
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;

  constructor(rootDir = env.storageRoot) {
    this.rootDir = path.resolve(process.cwd(), rootDir);
  }

  private resolveSafePath(domain: StorageDomain, relativeKey: string): string {
    const base = path.join(this.rootDir, domain);
    const resolved = path.resolve(base, relativeKey);
    if (!resolved.startsWith(base + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    return resolved;
  }

  async putObject(
    domain: StorageDomain,
    tenantId: string,
    extension: string,
    buffer: Buffer
  ): Promise<StoredObject> {
    assertSafeSegment(tenantId);
    assertSafeSegment(extension);
    const filename = `${crypto.randomUUID()}.${extension}`;
    const key = path.posix.join(tenantId, filename);
    const diskPath = this.resolveSafePath(domain, key);
    await fs.mkdir(path.dirname(diskPath), { recursive: true });
    await fs.writeFile(diskPath, buffer);

    if (domain === 'public') {
      return {
        key,
        publicUrl: `/api/v1/media/public/${tenantId}/${filename}`,
      };
    }
    return { key };
  }

  async getPrivateObjectAsDataUrl(key: string, mimeType = 'image/jpeg'): Promise<string | null> {
    try {
      const diskPath = this.resolveSafePath('private', key);
      const buf = await fs.readFile(diskPath);
      const ext = path.extname(diskPath).toLowerCase();
      const resolvedMime = MIME_BY_EXT[ext] || mimeType;
      return `data:${resolvedMime};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }

  async getPublicObjectBuffer(
    tenantId: string,
    filename: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    try {
      assertSafeSegment(tenantId);
      assertSafeSegment(filename);
      const key = path.posix.join(tenantId, filename);
      const diskPath = this.resolveSafePath('public', key);
      const buffer = await fs.readFile(diskPath);
      const ext = path.extname(filename).toLowerCase();
      return { buffer, mimeType: MIME_BY_EXT[ext] || 'application/octet-stream' };
    } catch {
      return null;
    }
  }

  async deleteObject(domain: StorageDomain, key: string): Promise<void> {
    try {
      const diskPath = this.resolveSafePath(domain, key);
      await fs.unlink(diskPath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

export const storageAdapter: StorageAdapter = new LocalStorageAdapter();
