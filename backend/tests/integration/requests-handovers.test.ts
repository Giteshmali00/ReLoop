import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditEventModel, HandoverModel, ListingModel, RequestModel } from '../../src/models/index.ts';
import {
  clearTestDb,
  createTinyPngDataUrl,
  seedActiveCategory,
  seedUserAndLogin,
  setupTestDb,
  teardownTestDb,
  testApp,
} from '../setup.ts';

describe('Listings, Concurrent One-Buyer Acceptance, Handovers, Reviews & Block Cascade', () => {
  beforeAll(setupTestDb);
  beforeEach(clearTestDb);
  afterAll(teardownTestDb);

  it('enforces atomic one-buyer acceptance on parallel requests, two-party completion, phone privacy, and reviews', async () => {
    await seedActiveCategory();
    const seller = await seedUserAndLogin({
      id: 'usr-seller',
      name: 'Asha Seller',
      email: 'asha.seller@met.edu',
      phone: '+91 98201 11111',
      graduationYear: 2026,
    });
    const buyer1 = await seedUserAndLogin({
      id: 'usr-buyer1',
      name: 'Rohan Buyer1',
      email: 'rohan.b1@met.edu',
      phone: '+91 98201 22222',
    });
    const buyer2 = await seedUserAndLogin({
      id: 'usr-buyer2',
      name: 'Meera Buyer2',
      email: 'meera.b2@met.edu',
      phone: '+91 98201 33333',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm',
      name: 'Campus Admin',
      email: 'adm@met.edu',
      role: 'admin',
    });

    const img = await createTinyPngDataUrl();
    const createRes = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({
        title: 'Casio Scientific Calculator',
        description: 'Clean calculator used for two semesters in MMS Finance.',
        categoryId: 'cat-books',
        listingType: 'sell',
        condition: 'Like New',
        price: 500,
        pickupArea: 'Library Foyer',
        images: [img],
        isClearance: true,
      });
    expect(createRes.status).toBe(201);
    const listingId = createRes.body.listing.id as string;

    // Pending listing is hidden from guests (404)
    const hiddenDetail = await request(testApp).get(`/api/v1/listings/${listingId}`);
    expect(hiddenDetail.status).toBe(404);

    // Admin approves listing
    const approveRes = await request(testApp)
      .post(`/api/v1/admin/listings/${listingId}/moderate`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'approve' });
    expect(approveRes.status).toBe(200);

    // Two buyers send requests
    const req1Res = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer1.cookie)
      .set('X-CSRF-Token', buyer1.csrf)
      .send({ listingId, message: 'Can pick up tomorrow at 4 PM near library.' });
    const req2Res = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer2.cookie)
      .set('X-CSRF-Token', buyer2.csrf)
      .send({ listingId, message: 'Interested! Can meet at library foyer today.' });
    expect(req1Res.status).toBe(201);
    expect(req2Res.status).toBe(201);

    const req1Id = req1Res.body.request.id as string;
    const req2Id = req2Res.body.request.id as string;

    // Concurrent parallel accept attempts -> exactly one 200 and one 409
    const [acc1, acc2] = await Promise.all([
      request(testApp)
        .post(`/api/v1/requests/${req1Id}/accept`)
        .set('Cookie', seller.cookie)
        .set('X-CSRF-Token', seller.csrf),
      request(testApp)
        .post(`/api/v1/requests/${req2Id}/accept`)
        .set('Cookie', seller.cookie)
        .set('X-CSRF-Token', seller.csrf),
    ]);

    const statuses = [acc1.status, acc2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winnerRes = acc1.status === 200 ? acc1 : acc2;
    const winnerBuyer = acc1.status === 200 ? buyer1 : buyer2;
    const loserBuyer = acc1.status === 200 ? buyer2 : buyer1;
    const handoverId = winnerRes.body.handover.id as string;

    const handoversCount = await HandoverModel.countDocuments({ listingId });
    expect(handoversCount).toBe(1);

    // Non-participant (loserBuyer) cannot view handover or phone
    const nonPart = await request(testApp)
      .get(`/api/v1/handovers/${handoverId}`)
      .set('Cookie', loserBuyer.cookie);
    expect(nonPart.status).toBe(403);

    // Open handover exposes counterpartPhone to participants
    const sellerView = await request(testApp)
      .get(`/api/v1/handovers/${handoverId}`)
      .set('Cookie', seller.cookie);
    expect(sellerView.status).toBe(200);
    expect(sellerView.body.counterpartPhone).toBeTruthy();

    // Review blocked before completion
    const prematureRev = await request(testApp)
      .post('/api/v1/reviews')
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({ handoverId, rating: 5, comment: 'Too early!' });
    expect(prematureRev.status).toBe(409);

    // First party confirms -> remains open
    const conf1 = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/confirm-completion`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf);
    expect(conf1.status).toBe(200);
    expect(conf1.body.handover.status).toBe('awaiting_plan');

    // Second distinct party confirms -> atomically completes handover, request & listing
    const conf2 = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/confirm-completion`)
      .set('Cookie', winnerBuyer.cookie)
      .set('X-CSRF-Token', winnerBuyer.csrf);
    expect(conf2.status).toBe(200);
    expect(conf2.body.handover.status).toBe('completed');
    expect(conf2.body.handover.completedBy).toBe('mutual');
    expect(conf2.body.handover.planSkipped).toBe(true);

    const listingDoc = await ListingModel.findOne({ id: listingId }).lean();
    expect(listingDoc?.status).toBe('completed');

    // Phone is hidden once handover closes
    const closedView = await request(testApp)
      .get(`/api/v1/handovers/${handoverId}`)
      .set('Cookie', seller.cookie);
    expect(closedView.body.counterpartPhone).toBeNull();

    // Post-completion review works and reviewee is derived server-side
    const revRes = await request(testApp)
      .post('/api/v1/reviews')
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({
        handoverId,
        rating: 5,
        comment: 'Punctual campus handover!',
        revieweeId: 'usr-adm', // spoofed reviewee must be ignored
      });
    expect(revRes.status).toBe(201);
    expect(revRes.body.review.revieweeId).not.toBe('usr-adm');
  });

  it('executes full seller & buyer block cascade and writes audit trail', async () => {
    await seedActiveCategory();
    const target = await seedUserAndLogin({
      id: 'usr-target',
      name: 'Target Student',
      email: 'target@met.edu',
    });
    const otherSeller = await seedUserAndLogin({
      id: 'usr-other-seller',
      name: 'Other Seller',
      email: 'other@met.edu',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm-b',
      name: 'Admin Blocker',
      email: 'adm-b@met.edu',
      role: 'admin',
    });

    const img = await createTinyPngDataUrl();
    // Target creates a listing (approved)
    const targetLstRes = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', target.cookie)
      .set('X-CSRF-Token', target.csrf)
      .send({
        title: 'Target Textbook Item',
        description: 'Textbook posted by student who will later be blocked.',
        categoryId: 'cat-books',
        listingType: 'donate',
        condition: 'Good',
        pickupArea: 'Main Gate',
        images: [img],
      });
    const targetListingId = targetLstRes.body.listing.id as string;
    await request(testApp)
      .post(`/api/v1/admin/listings/${targetListingId}/moderate`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'approve' });

    // Other seller creates a listing; target requests & gets accepted
    const otherLstRes = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', otherSeller.cookie)
      .set('X-CSRF-Token', otherSeller.csrf)
      .send({
        title: 'Other Student Lamp',
        description: 'Study lamp reserved by target before block cascade.',
        categoryId: 'cat-books',
        listingType: 'donate',
        condition: 'Good',
        pickupArea: 'Hostel',
        images: [img],
      });
    const otherListingId = otherLstRes.body.listing.id as string;
    await request(testApp)
      .post(`/api/v1/admin/listings/${otherListingId}/moderate`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'approve' });

    const reqRes = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', target.cookie)
      .set('X-CSRF-Token', target.csrf)
      .send({ listingId: otherListingId, message: 'Can collect the lamp near hostel gate.' });
    await request(testApp)
      .post(`/api/v1/requests/${reqRes.body.request.id}/accept`)
      .set('Cookie', otherSeller.cookie)
      .set('X-CSRF-Token', otherSeller.csrf);

    // Block target student
    const blockRes = await request(testApp)
      .post('/api/v1/admin/students/usr-target/status')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'block', reason: 'Repeated no-shows on campus handovers.' });
    expect(blockRes.status).toBe(200);
    expect(blockRes.body.student.accountStatus).toBe('blocked');

    // Target session invalidated immediately
    const meAfterBlock = await request(testApp)
      .get('/api/v1/auth/me')
      .set('Cookie', target.cookie);
    expect(meAfterBlock.body.user).toBeNull();

    // Target listing removed; otherSeller listing reopened to approved
    const targetListing = await ListingModel.findOne({ id: targetListingId }).lean();
    const otherListing = await ListingModel.findOne({ id: otherListingId }).lean();
    const targetReq = await RequestModel.findOne({ id: reqRes.body.request.id }).lean();
    expect(targetListing?.status).toBe('removed');
    expect(otherListing?.status).toBe('approved');
    expect(targetReq?.status).toBe('cancelled');

    const audit = await AuditEventModel.findOne({ action: 'STUDENT_BLOCKED', entityId: 'usr-target' }).lean();
    expect(audit).toBeTruthy();
  });
});
