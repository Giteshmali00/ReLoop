import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RequestModel } from '../../src/models/index.ts';
import {
  clearTestDb,
  createTinyPngDataUrl,
  seedActiveCategory,
  seedUserAndLogin,
  setupTestDb,
  teardownTestDb,
  testApp,
} from '../setup.ts';

describe('Listings, Bundles, Clearance, Discovery, Favorites & Reports', () => {
  beforeAll(setupTestDb);
  beforeEach(clearTestDb);
  afterAll(teardownTestDb);

  it('validates bundle bounds (2–20), graduation clearance, edit/withdraw rules, and discovery filters', async () => {
    await seedActiveCategory('cat-books', 'Textbooks & Notes');
    await seedActiveCategory('cat-hostel', 'Hostel & Dorm');

    const gradSeller = await seedUserAndLogin({
      id: 'usr-grad',
      name: 'Graduating Seller',
      email: 'grad@met.edu',
      graduationYear: 2026,
    });
    const nonGradSeller = await seedUserAndLogin({
      id: 'usr-nongrad',
      name: 'NonGrad Seller',
      email: 'nongrad@met.edu',
    });
    const buyer = await seedUserAndLogin({
      id: 'usr-buyer',
      name: 'Buyer Student',
      email: 'buyer@met.edu',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm-d',
      name: 'Admin Disc',
      email: 'adm-d@met.edu',
      role: 'admin',
    });

    const img = await createTinyPngDataUrl();

    // Graduation Clearance without graduationYear -> 400
    const noGradRes = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', nonGradSeller.cookie)
      .set('X-CSRF-Token', nonGradSeller.csrf)
      .send({
        title: 'Clearance Lamp Without Grad Year',
        description: 'Should fail because seller has no declared graduation year.',
        categoryId: 'cat-hostel',
        listingType: 'donate',
        condition: 'Good',
        pickupArea: 'Hostel Gate',
        images: [img],
        isClearance: true,
      });
    expect(noGradRes.status).toBe(400);

    // Bundle with 1 item -> 400
    const oneItemBundle = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', gradSeller.cookie)
      .set('X-CSRF-Token', gradSeller.csrf)
      .send({
        title: 'Invalid 1-Item Bundle',
        description: 'Should fail because bundle needs between 2 and 20 items.',
        categoryId: 'cat-hostel',
        listingType: 'sell',
        condition: 'Good',
        price: 500,
        pickupArea: 'Hostel',
        images: [img],
        isClearance: true,
        isBundle: true,
        bundleItems: [{ name: 'Kettle', quantity: 1, condition: 'Good' }],
      });
    expect(oneItemBundle.status).toBe(400);

    // Valid 2-item clearance bundle -> 201
    const validBundle = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', gradSeller.cookie)
      .set('X-CSRF-Token', gradSeller.csrf)
      .send({
        title: 'Valid 2-Item Clearance Pack',
        description: 'Hostel kettle and desk lamp bundle ready for campus pickup.',
        categoryId: 'cat-hostel',
        listingType: 'sell',
        condition: 'Good',
        price: 800,
        pickupArea: 'Main Canteen',
        images: [img],
        isClearance: true,
        isBundle: true,
        bundleItems: [
          { name: 'Electric Kettle', quantity: 1, condition: 'Good' },
          { name: 'LED Desk Lamp', quantity: 1, condition: 'Like New' },
        ],
      });
    expect(validBundle.status).toBe(201);
    const bundleId = validBundle.body.listing.id as string;

    // Approve bundle
    await request(testApp)
      .post(`/api/v1/admin/listings/${bundleId}/moderate`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'approve' });

    // Browse clearance filter & stats
    const browseRes = await request(testApp).get('/api/v1/listings?clearance=true&q=Kettle');
    expect(browseRes.status).toBe(200);
    expect(browseRes.body.items).toHaveLength(1);
    expect(browseRes.body.clearanceStats.listed).toBe(1);
    expect(browseRes.body.clearanceStats.available).toBe(1);

    // Idempotent favorites
    const fav1 = await request(testApp)
      .post(`/api/v1/favorites/${bundleId}`)
      .set('Cookie', buyer.cookie)
      .set('X-CSRF-Token', buyer.csrf);
    const fav2 = await request(testApp)
      .post(`/api/v1/favorites/${bundleId}`)
      .set('Cookie', buyer.cookie)
      .set('X-CSRF-Token', buyer.csrf);
    expect(fav1.body.favoritesCount).toBe(1);
    expect(fav2.body.favoritesCount).toBe(1);

    // Duplicate open report refused
    const rep1 = await request(testApp)
      .post('/api/v1/reports')
      .set('Cookie', buyer.cookie)
      .set('X-CSRF-Token', buyer.csrf)
      .send({ listingId: bundleId, reason: 'Misleading condition' });
    const rep2 = await request(testApp)
      .post('/api/v1/reports')
      .set('Cookie', buyer.cookie)
      .set('X-CSRF-Token', buyer.csrf)
      .send({ listingId: bundleId, reason: 'Misleading condition' });
    expect(rep1.status).toBe(201);
    expect(rep2.status).toBe(409);

    // Buyer requests bundle -> seller edit blocked, seller withdraw closes request
    const reqRes = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer.cookie)
      .set('X-CSRF-Token', buyer.csrf)
      .send({ listingId: bundleId, message: 'Interested in the entire hostel clearance pack.' });
    expect(reqRes.status).toBe(201);

    const editBlocked = await request(testApp)
      .patch(`/api/v1/listings/${bundleId}`)
      .set('Cookie', gradSeller.cookie)
      .set('X-CSRF-Token', gradSeller.csrf)
      .send({ title: 'Updated Title' });
    expect(editBlocked.status).toBe(409);

    const withdrawRes = await request(testApp)
      .post(`/api/v1/listings/${bundleId}/withdraw`)
      .set('Cookie', gradSeller.cookie)
      .set('X-CSRF-Token', gradSeller.csrf)
      .send({ reason: 'Passed on to roommate' });
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.listing.status).toBe('withdrawn');

    const closedReq = await RequestModel.findOne({ id: reqRes.body.request.id }).lean();
    expect(closedReq?.status).toBe('closed');
  });
});
