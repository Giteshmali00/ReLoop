import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.ts';
import { connectDatabase, disconnectDatabase } from '../src/config/database.ts';
import { env } from '../src/config/env.ts';
import { ensureDefaultTenant } from '../src/config/seed.ts';
import { CategoryModel, UserModel } from '../src/models/index.ts';
import { resetLoginThrottleForTests } from '../src/services/auth.service.ts';
import { hashPassword } from '../src/utils/crypto.ts';

export const testApp = createApp();

export async function setupTestDb() {
  process.env.NODE_ENV = 'test';
  await connectDatabase();
  await ensureDefaultTenant();
}

export async function clearTestDb() {
  resetLoginThrottleForTests();
  const collections = Object.values(mongoose.connection.collections);
  for (const col of collections) {
    if (col.collectionName === 'tenants') continue;
    await col.deleteMany({});
  }
  await ensureDefaultTenant();
  const storagePath = path.resolve(process.cwd(), env.storageRoot);
  await fs.rm(storagePath, { recursive: true, force: true }).catch(() => undefined);
}

export async function teardownTestDb() {
  await disconnectDatabase();
  const storagePath = path.resolve(process.cwd(), env.storageRoot);
  await fs.rm(storagePath, { recursive: true, force: true }).catch(() => undefined);
}

export async function createTinyPngDataUrl(): Promise<string> {
  const buf = await sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 24, g: 112, b: 84 } },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${buf.toString('base64')}`;
}

export function extractAuthCookies(res: request.Response): { cookie: string; csrf: string } {
  const setCookie = res.headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  let sidPair = '';
  let csrf = '';
  for (const raw of list) {
    const first = raw.split(';')[0];
    if (first.startsWith('reloop_sid=')) {
      sidPair = first;
    } else if (first.startsWith('reloop_csrf=')) {
      csrf = decodeURIComponent(first.slice('reloop_csrf='.length));
    }
  }
  return { cookie: `${sidPair}; reloop_csrf=${encodeURIComponent(csrf)}`, csrf };
}

export async function seedUserAndLogin(opts: {
  id: string;
  name: string;
  email: string;
  role?: 'student' | 'admin';
  verificationStatus?: 'not_submitted' | 'pending' | 'verified' | 'rejected';
  phone?: string;
  graduationYear?: number;
}) {
  const password = 'Password123';
  await UserModel.create({
    id: opts.id,
    tenantId: env.defaultTenantId,
    name: opts.name,
    email: opts.email.toLowerCase(),
    passwordHash: hashPassword(password),
    role: opts.role || 'student',
    accountStatus: 'active',
    verificationStatus: opts.verificationStatus || 'verified',
    college: env.defaultCollegeName,
    phone: opts.phone,
    graduationYear: opts.graduationYear,
    showCoursePublicly: true,
    createdAt: new Date(),
  });

  const res = await request(testApp)
    .post('/api/v1/auth/login')
    .send({ email: opts.email, password });
  if (res.status !== 200) {
    throw new Error(`Test login failed for ${opts.email}: ${res.status}`);
  }
  return extractAuthCookies(res);
}

export async function seedActiveCategory(id = 'cat-books', name = 'Textbooks & Notes') {
  await CategoryModel.create({
    id,
    tenantId: env.defaultTenantId,
    name,
    normalizedName: name.toLowerCase(),
    active: true,
    createdAt: new Date(),
  });
}
