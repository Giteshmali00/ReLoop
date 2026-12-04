import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NotificationModel } from '../../src/models/index.ts';
import {
  clearTestDb,
  createTinyPngDataUrl,
  seedActiveCategory,
  seedUserAndLogin,
  setupTestDb,
  teardownTestDb,
  testApp,
} from '../setup.ts';

describe('Handover Plan, Cancel/Reopen, Review Moderation, Categories & Admin Overview', () => {
  beforeAll(setupTestDb);
  beforeEach(clearTestDb);
  afterAll(teardownTestDb);

  it('enforces handover plan rules, cancel reopening, review moderation, category deactivation, and admin force-actions', async () => {
    await seedActiveCategory('cat-books', 'Textbooks & Notes');
    const seller = await seedUserAndLogin({
      id: 'usr-sel',
      name: 'Seller One',
      email: 'sel@met.edu',
      phone: '+91 98201 44444',
    });
    const buyer1 = await seedUserAndLogin({
      id: 'usr-b1',
      name: 'Buyer One',
      email: 'b1@met.edu',
    });
    const buyer2 = await seedUserAndLogin({
      id: 'usr-b2',
      name: 'Buyer Two',
      email: 'b2@met.edu',
    });
    const admin = await seedUserAndLogin({
      id: 'usr-adm-e',
      name: 'Admin Edge',
      email: 'adm-e@met.edu',
      role: 'admin',
    });

    const img = await createTinyPngDataUrl();
    const createRes = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({
        title: 'Quantitative Finance Workbook',
        description: 'Complete workbook with solved case studies for MMS Semester 2.',
        categoryId: 'cat-books',
        listingType: 'sell',
        condition: 'Good',
        price: 400,
        pickupArea: 'Library Foyer',
        images: [img],
      });
    const listingId = createRes.body.listing.id as string;

    await request(testApp)
      .post(`/api/v1/admin/listings/${listingId}/moderate`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ action: 'approve' });

    const r1 = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer1.cookie)
      .set('X-CSRF-Token', buyer1.csrf)
      .send({ listingId, message: 'Can pick up near library tomorrow afternoon.' });
    const r2 = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer2.cookie)
      .set('X-CSRF-Token', buyer2.csrf)
      .send({ listingId, message: 'Interested in buying at full asking price.' });

    const acc = await request(testApp)
      .post(`/api/v1/requests/${r1.body.request.id}/accept`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf);
    const handoverId = acc.body.handover.id as string;

    // Plan in the past -> 400
    const pastPlan = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/plan`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({
        location: 'Main Canteen',
        scheduledAt: new Date(Date.now() - 60_000).toISOString(),
      });
    expect(pastPlan.status).toBe(400);

    // Valid plan -> proposer cannot confirm own plan; other party confirms
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const validPlan = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/plan`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({ location: 'MET Library Foyer', scheduledAt: futureIso });
    expect(validPlan.status).toBe(200);

    const selfConfirm = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/confirm-plan`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf);
    expect(selfConfirm.status).toBe(409);

    const otherConfirm = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/confirm-plan`)
      .set('Cookie', buyer1.cookie)
      .set('X-CSRF-Token', buyer1.csrf);
    expect(otherConfirm.status).toBe(200);
    expect(otherConfirm.body.handover.status).toBe('planned');

    // Buyer1 cancels handover -> listing reopens to approved and buyer2 receives listing_reopened notification
    const cancelRes = await request(testApp)
      .post(`/api/v1/handovers/${handoverId}/cancel`)
      .set('Cookie', buyer1.cookie)
      .set('X-CSRF-Token', buyer1.csrf)
      .send({ outcome: 'cancelled', reason: 'Schedule conflict on campus.' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.handover.status).toBe('cancelled');

    const reopenedNotif = await NotificationModel.findOne({
      userId: 'usr-b2',
      type: 'listing_reopened',
    }).lean();
    expect(reopenedNotif).toBeTruthy();

    // Buyer2 sends fresh request -> seller accepts -> admin force-completes with note
    const r2New = await request(testApp)
      .post('/api/v1/requests')
      .set('Cookie', buyer2.cookie)
      .set('X-CSRF-Token', buyer2.csrf)
      .send({ listingId, message: 'Sending fresh request after listing reopened!' });
    expect(r2New.status).toBe(201);

    const acc2 = await request(testApp)
      .post(`/api/v1/requests/${r2New.body.request.id}/accept`)
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf);
    const handover2Id = acc2.body.handover.id as string;

    const forceRes = await request(testApp)
      .post(`/api/v1/admin/handovers/${handover2Id}/force`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        action: 'force_complete',
        note: 'Both students confirmed via campus desk in person.',
      });
    expect(forceRes.status).toBe(200);
    expect(forceRes.body.handover.completedBy).toBe('admin_force');

    // Overview separates forceCompleted from mutuallyConfirmed
    const overviewRes = await request(testApp)
      .get('/api/v1/admin/overview')
      .set('Cookie', admin.cookie);
    expect(overviewRes.body.stats.forceCompleted).toBe(1);
    expect(overviewRes.body.stats.mutuallyConfirmed).toBe(0);

    // Review submitted & hidden -> public profile hides it and recalculates rating
    const revRes = await request(testApp)
      .post('/api/v1/reviews')
      .set('Cookie', buyer2.cookie)
      .set('X-CSRF-Token', buyer2.csrf)
      .send({ handoverId: handover2Id, rating: 4, comment: 'Good book!' });
    expect(revRes.status).toBe(201);

    const pubBefore = await request(testApp).get('/api/v1/profiles/usr-sel');
    expect(pubBefore.body.profile.reviewCount).toBe(1);
    expect(pubBefore.body.profile.ratingAverage).toBe(4);
    expect(pubBefore.body.profile.phone).toBeUndefined();
    expect(pubBefore.body.profile.email).toBeUndefined();

    await request(testApp)
      .post(`/api/v1/admin/reviews/${revRes.body.review.id}/visibility`)
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ hidden: true, reason: 'Inappropriate language removed.' });

    const pubAfter = await request(testApp).get('/api/v1/profiles/usr-sel');
    expect(pubAfter.body.profile.reviewCount).toBe(0);
    expect(pubAfter.body.profile.ratingAverage).toBeNull();

    // Category deactivation hides from /categories and blocks new listings
    await request(testApp)
      .patch('/api/v1/admin/categories/cat-books')
      .set('Cookie', admin.cookie)
      .set('X-CSRF-Token', admin.csrf)
      .send({ active: false });

    const catsRes = await request(testApp).get('/api/v1/categories');
    expect(catsRes.body.categories).toHaveLength(0);

    const deactivatedCatListing = await request(testApp)
      .post('/api/v1/listings')
      .set('Cookie', seller.cookie)
      .set('X-CSRF-Token', seller.csrf)
      .send({
        title: 'Blocked Category Item',
        description: 'Should fail because category cat-books is deactivated.',
        categoryId: 'cat-books',
        listingType: 'donate',
        condition: 'Good',
        pickupArea: 'Library',
        images: [img],
      });
    expect(deactivatedCatListing.status).toBe(400);
  });
});
