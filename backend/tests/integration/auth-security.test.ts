import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clearTestDb,
  createTinyPngDataUrl,
  extractAuthCookies,
  seedActiveCategory,
  seedUserAndLogin,
  setupTestDb,
  teardownTestDb,
  testApp,
} from '../setup.ts';

describe('Auth, CSRF, RBAC & Verification Security', () => {
  beforeAll(setupTestDb);
  beforeEach(clearTestDb);
  afterAll(teardownTestDb);

  it('registers student with server-enforced defaults and prevents duplicate email', async () => {
    const res = await request(testApp).post('/api/v1/auth/register').send({
      name: 'New Student',
      email: 'NEW.Student@met.edu',
      password: 'Password123',
      role: 'admin',
      verificationStatus: 'verified',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('new.student@met.edu');
    expect(res.body.user.role).toBe('student');
    expect(res.body.user.verificationStatus).toBe('not_submitted');
    expect(res.body.user.passwordHash).toBeUndefined();

    const dup = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Duplicate',
      email: 'new.student@met.edu',
      password: 'Password123',
    });
    expect(dup.status).toBe(409);
  });

  it('returns identical error for unknown email and wrong password, and throttles failures', async () => {
    await seedUserAndLogin({
      id: 'usr-s1',
      name: 'Student One',
      email: 's1@met.edu',
      verificationStatus: 'not_submitted',
    });

    const unknownRes = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@met.edu', password: 'Password123' });
    const wrongPassRes = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 's1@met.edu', password: 'WrongPassword1' });

    expect(unknownRes.status).toBe(401);
    expect(wrongPassRes.status).toBe(401);
    expect(unknownRes.body.message).toBe(wrongPassRes.body.message);

    for (let i = 0; i < 8; i += 1) {
      await request(testApp)
        .post('/api/v1/auth/login')
        .send({ email: 's1@met.edu', password: 'WrongPassword1' });
    }
    const throttled = await request(testApp)
      .post('/api/v1/auth/login')
      .send({ email: 's1@met.edu', password: 'Password123' });
    expect(throttled.status).toBe(429);
  });

  it('enforces CSRF header on authenticated writes and RBAC across student/admin/unverified boundaries', async () => {
    await seedActiveCategory();
    const unverified = await seedUserAndLogin({
      id: 'usr-unver',
      name: 'Unverified Student',
      email: 'unver@met.edu',
      verificationStatus: 'not_submitted',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm',
      name: 'Admin User',
      email: 'admin@met.edu',
      role: 'admin',
    });

    // Missing CSRF header -> 403
    const noCsrf = await request(testApp)
      .patch('/api/v1/auth/profile')
      .set('Cookie', unverified.cookie)
      .send({ name: 'Changed Name' });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.code).toBe('CSRF_INVALID');

    // Unverified student cannot create listing
    const img = await createTinyPngDataUrl();
    const unverCreate = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', unverified.cookie)
      .set('X-CSRF-Token', unverified.csrf)
      .send({
        title: 'Test Textbook Listing',
        description: 'A detailed description that exceeds twenty characters.',
        categoryId: 'cat-books',
        listingType: 'sell',
        condition: 'Good',
        price: 200,
        pickupArea: 'Library',
        images: [img],
      });
    expect(unverCreate.status).toBe(403);

    // Student cannot access admin routes
    const studentAdminCall = await request(testApp)
      .get('/api/v1/admin/overview')
      .set('Cookie', unverified.cookie);
    expect(studentAdminCall.status).toBe(403);

    // Admin cannot perform student trading writes
    const adminListCall = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({});
    expect(adminListCall.status).toBe(403);
  });

  it('completes verification lifecycle, keeps ID image private, and purges it after decision', async () => {
    const student = await seedUserAndLogin({
      id: 'usr-v1',
      name: 'Verify Me',
      email: 'verifyme@met.edu',
      verificationStatus: 'not_submitted',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm2',
      name: 'Admin Two',
      email: 'admin2@met.edu',
      role: 'admin',
    });

    const idImage = await createTinyPngDataUrl();
    const submitRes = await request(testApp)
      .post('/api/v1/verification')
      .set('Cookie', student.cookie)
      .set('X-CSRF-Token', student.csrf)
      .send({
        enrolmentNumber: 'MET-2026-001',
        course: 'MMS Finance',
        yearOfStudy: 1,
        graduationYear: 2028,
        consentAccepted: true,
        idImage,
      });

    expect(submitRes.status).toBe(201);
    const subId = submitRes.body.submission.id as string;

    // Duplicate pending submission refused
    const dupRes = await request(testApp)
      .post('/api/v1/verification')
      .set('Cookie', student.cookie)
      .set('X-CSRF-Token', student.csrf)
      .send({
        enrolmentNumber: 'MET-2026-001',
        course: 'MMS Finance',
        yearOfStudy: 1,
        graduationYear: 2028,
        consentAccepted: true,
        idImage,
      });
    expect(dupRes.status).toBe(409);

    // Student cannot view ID image endpoint
    const studentImgAttempt = await request(testApp)
      .get(`/api/v1/admin/verifications/${subId}/id-image`)
      .set('Cookie', student.cookie);
    expect(studentImgAttempt.status).toBe(403);

    // Admin can view ID image with Cache-Control: no-store
    const adminImg = await request(testApp)
      .get(`/api/v1/admin/verifications/${subId}/id-image`)
      .set('Cookie', admin.cookie);
    expect(adminImg.status).toBe(200);
    expect(adminImg.headers['cache-control']).toContain('no-store');
    expect(adminImg.body.imageUrl).toMatch(/^data:image\/png;base64,/);

    // Admin approves -> ID image purged & student verified
    const decideRes = await request(testApp)
      .post(`/api/v1/admin/verifications/${subId}/decide`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ decision: 'approved', reason: 'Valid student ID card.' });
    expect(decideRes.status).toBe(200);
    expect(decideRes.body.status).toBe('approved');

    // Run outbox worker purge and verify image is gone
    const { processDueOutboxJobs } = await import('../../src/jobs/outboxWorker.ts');
    const processed = await processDueOutboxJobs();
    expect(processed).toBe(1);

    const afterPurge = await request(testApp)
      .get(`/api/v1/admin/verifications/${subId}/id-image`)
      .set('Cookie', admin.cookie);
    expect(afterPurge.status).toBe(404);

    // Verify extractAuthCookies helper works on fresh register too
    const reg = await request(testApp).post('/api/v1/auth/register').send({
      name: 'Fresh User',
      email: 'fresh@met.edu',
      password: 'Password123',
    });
    const tokens = extractAuthCookies(reg);
    expect(tokens.csrf.length).toBeGreaterThan(10);
  });
});
