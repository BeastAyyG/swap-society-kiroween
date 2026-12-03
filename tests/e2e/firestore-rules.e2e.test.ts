import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { serverTimestamp } from 'firebase/firestore';
import {
    assertEmulatorsReachable,
    initRulesTestEnv,
    eduInContext,
    nonEduInContext,
    unverifiedEduInContext,
    unauthContext,
    assertFails,
    assertSucceeds,
    type RulesTestEnvironment,
} from '../helpers/emulator';
import {
    makeAuctionListingDoc,
    makeConsentDoc,
    makeConversationDoc,
    makeListingDoc,
    makeMessageDoc,
    makeOfferDoc,
    makeReviewDoc,
    makeUserDoc,
    uniqueId,
} from '../helpers/fixtures';

let testEnv: RulesTestEnvironment;

describe('E2E-F9, F10, F11, F12 & Hardened Firestore Rules (Rules Unit Testing)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable({ requireFunctions: false });
        testEnv = await initRulesTestEnv();
    });

    afterEach(async () => {
        if (testEnv) {
            await testEnv.clearFirestore();
        }
    });

    // Fix 3: bidding is enforced server-side through /config/bidding.
    // Seed enabled == true before each test so bid tests exercise the
    // bid rules themselves; the disabled case is covered by the static
    // config test (no doc means no bids). clearFirestore wipes the doc,
    // so this must run per test, not once in beforeAll.
    beforeEach(async () => {
        if (testEnv) {
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('config').doc('bidding').set({ enabled: true });
            });
        }
    });

    afterAll(async () => {
        if (testEnv) {
            await testEnv.cleanup();
        }
    });

    // =========================================================================
    // E2E-F9: Listings Rules & CRUD Boundaries (10 cases)
    // =========================================================================
    describe('E2E-F9: Listings rules', () => {
        it('T1-F9-01: campus seller can create listing with sellerId == uid, valid title, price >= 0, status active', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            const db = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(db.collection('listings').doc(listingId).set(makeListingDoc(sellerId)));
        });

        it('T1-F9-02: unauthenticated and non-campus reads on /listings are denied with PERMISSION_DENIED', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            await assertFails(unauthContext(testEnv).firestore().collection('listings').doc(listingId).get());
            await assertFails(nonEduInContext(testEnv, 'outsider').firestore().collection('listings').doc(listingId).get());
            await assertFails(nonEduInContext(testEnv, 'false_claim', 'x@gmail.com').firestore().collection('listings').get());
        });

        it('T1-F9-03: non-owner campus user B cannot update seller A listing price or status', async () => {
            const sellerId = uniqueId('seller');
            const otherId = uniqueId('other');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            const otherDb = eduInContext(testEnv, otherId).firestore();
            await assertFails(otherDb.collection('listings').doc(listingId).update({ price: 1 }));
            await assertFails(otherDb.collection('listings').doc(listingId).update({ status: 'deleted' }));
        });

        it('T1-F9-04: seller can soft-delete own listing (status: deleted) preserving sellerId and createdAt', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            const db = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(db.collection('listings').doc(listingId).set(makeListingDoc(sellerId)));
            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'deleted' }));
        });

        it('T1-F9-05: hard deleteDoc on /listings is denied even for owner', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            const db = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(db.collection('listings').doc(listingId).set(makeListingDoc(sellerId)));
            await assertFails(db.collection('listings').doc(listingId).delete());
        });

        it('T2-F9-01: empty title or negative price fails PERMISSION_DENIED; free item price 0 succeeds', async () => {
            const sellerId = uniqueId('seller');
            const db = eduInContext(testEnv, sellerId).firestore();

            await assertFails(db.collection('listings').doc(uniqueId('l1')).set(makeListingDoc(sellerId, { title: '' })));
            await assertFails(db.collection('listings').doc(uniqueId('l2')).set(makeListingDoc(sellerId, { price: -1 })));
            await assertSucceeds(db.collection('listings').doc(uniqueId('l3')).set(makeListingDoc(sellerId, { price: 0 })));
        });

        it('T2-F9-02: listing create only accepts status active; deleted/bogus/sold/rented/paused fail', async () => {
            const sellerId = uniqueId('seller');
            const db = eduInContext(testEnv, sellerId).firestore();

            // D5: a listing is always born active — sold/rented are server-only,
            // and a client cannot pre-pause a listing it just created.
            for (const bad of ['deleted', 'bogus', 'sold', 'rented', 'paused'] as const) {
                await assertFails(
                    db.collection('listings').doc(uniqueId('bad')).set({ ...makeListingDoc(sellerId), status: bad })
                );
            }

            await assertSucceeds(db.collection('listings').doc(uniqueId('ok')).set(makeListingDoc(sellerId, { status: 'active' })));
        });

        it('T2-F9-03: forged sellerId on create fails with PERMISSION_DENIED', async () => {
            const attackerId = uniqueId('attacker');
            const victimId = uniqueId('victim');
            const db = eduInContext(testEnv, attackerId).firestore();
            await assertFails(db.collection('listings').doc(uniqueId('forge')).set(makeListingDoc(victimId)));
        });

        it('T2-F9-04: owner cannot mutate sellerId or createdAt on update', async () => {
            const sellerId = uniqueId('seller');
            const otherId = uniqueId('other');
            const listingId = uniqueId('lst');
            const db = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(db.collection('listings').doc(listingId).set(makeListingDoc(sellerId)));

            await assertFails(db.collection('listings').doc(listingId).update({ sellerId: otherId }));
            await assertFails(db.collection('listings').doc(listingId).update({ createdAt: new Date(0) }));
        });

        it('FIX4: listing create requires a live hostel, and /users hostel must be live', async () => {
            const sellerId = uniqueId('seller');
            const db = eduInContext(testEnv, sellerId).firestore();
            // A non-live hostel cannot list, even though the seller is a
            // verified campus user.
            await assertFails(
                db.collection('listings').doc(uniqueId('tista')).set(makeListingDoc(sellerId, { hostel: 'Tista' }))
            );
            // A live hostel lists fine.
            await assertSucceeds(
                db.collection('listings').doc(uniqueId('veda')).set(makeListingDoc(sellerId, { hostel: 'Vedavati' }))
            );
            await assertSucceeds(
                db.collection('listings').doc(uniqueId('gangab')).set(makeListingDoc(sellerId, { hostel: 'Bhramaputra (Ganga B)' }))
            );
            // A user's /users profile may switch freely between any official campus hostel,
            // while non-campus hostel strings remain rejected.
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('users').doc(sellerId).set(makeUserDoc(sellerId));
            });
            await assertFails(db.collection('users').doc(sellerId).update({ hostel: 'Off Campus' }));
            await assertSucceeds(db.collection('users').doc(sellerId).update({ hostel: 'Tista' }));
            await assertSucceeds(db.collection('users').doc(sellerId).update({ hostel: 'Bhramaputra (Ganga B)' }));
            await assertSucceeds(db.collection('users').doc(sellerId).update({ hostel: 'Ganga A' }));
        });

        it('T2-F9-05: auction listing preserves all 8 auction fields in Firestore', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const listingId = uniqueId('auc');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(
                    makeAuctionListingDoc(sellerId, {
                        startingBid: 500,
                        currentBid: 750,
                        currentBidderId: buyerId,
                        currentBidderName: 'Buyer B',
                        bidCount: 2,
                    })
                );
            });

            const snap = await assertSucceeds(eduInContext(testEnv, buyerId).firestore().collection('listings').doc(listingId).get());
            const d = snap.data() as Record<string, unknown>;
            expect(d.isAuction).toBe(true);
            expect(d.auctionStartTime).toBeDefined();
            expect(d.auctionEndTime).toBeDefined();
            expect(d.startingBid).toBe(500);
            expect(d.currentBid).toBe(750);
            expect(d.currentBidderId).toBe(buyerId);
            expect(d.currentBidderName).toBe('Buyer B');
            expect(d.bidCount).toBe(2);
        });
    });

    // =========================================================================
    // E2E-F10: Offers Rules & Status Transitions (10 cases)
    // =========================================================================
    describe('E2E-F10: Offers rules', () => {
        it('T1-F10-01: campus buyer creates valid pending offer on an ACTIVE listing owned by the claimed seller', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const offerId = uniqueId('off');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            const buyerDb = eduInContext(testEnv, buyerId).firestore();
            await assertSucceeds(buyerDb.collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, listingId)));

            // F1: the offer is bound to the REAL listing at create time.
            await assertFails(
                buyerDb.collection('offers').doc(uniqueId('noLst')).set(makeOfferDoc(buyerId, sellerId, uniqueId('ghost')))
            );
            // F1: claiming a different seller than the listing's owner fails.
            await assertFails(
                buyerDb
                    .collection('offers')
                    .doc(uniqueId('wrongSeller'))
                    .set(makeOfferDoc(buyerId, uniqueId('impostor'), listingId))
            );
        });

        it('T1-F10-02: buyer and seller can read offer; third-party campus user C is denied read and update', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const thirdId = uniqueId('third');
            const offerId = uniqueId('off');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, uniqueId('lst')));
            });

            await assertSucceeds(eduInContext(testEnv, buyerId).firestore().collection('offers').doc(offerId).get());
            await assertSucceeds(eduInContext(testEnv, sellerId).firestore().collection('offers').doc(offerId).get());

            const thirdDb = eduInContext(testEnv, thirdId).firestore();
            await assertFails(thirdDb.collection('offers').doc(offerId).get());
            await assertFails(thirdDb.collection('offers').doc(offerId).update({ status: 'accepted' }));
            await assertFails(thirdDb.collection('offers').doc(offerId).update({ status: 'declined' }));
            await assertFails(thirdDb.collection('offers').doc(offerId).update({ status: 'withdrawn' }));
        });

        it('T1-F10-03: seller transitions pending offer to accepted or declined', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const o1 = uniqueId('o1');
            const o2 = uniqueId('o2');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(o1).set(makeOfferDoc(buyerId, sellerId, uniqueId('l1')));
                await ctx.firestore().collection('offers').doc(o2).set(makeOfferDoc(buyerId, sellerId, uniqueId('l2')));
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(sellerDb.collection('offers').doc(o1).update({ status: 'accepted' }));
            await assertSucceeds(sellerDb.collection('offers').doc(o2).update({ status: 'declined' }));
        });

        it('T1-F10-04: buyer transitions pending offer to withdrawn', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const offerId = uniqueId('off');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, uniqueId('lst')));
            });

            await assertSucceeds(eduInContext(testEnv, buyerId).firestore().collection('offers').doc(offerId).update({ status: 'withdrawn' }));
        });

        it('T1-F10-05: legacy rejected and cancelled statuses are rejected by firestore.rules', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const o1 = uniqueId('o1');
            const o2 = uniqueId('o2');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(o1).set(makeOfferDoc(buyerId, sellerId, uniqueId('l1')));
                await ctx.firestore().collection('offers').doc(o2).set(makeOfferDoc(buyerId, sellerId, uniqueId('l2')));
            });

            await assertFails(eduInContext(testEnv, sellerId).firestore().collection('offers').doc(o1).update({ status: 'rejected' }));
            await assertFails(eduInContext(testEnv, buyerId).firestore().collection('offers').doc(o2).update({ status: 'cancelled' }));
        });

        it('T2-F10-01: self-offer (sellerId == uid) and zero/negative offerPrice fail PERMISSION_DENIED', async () => {
            const uid = uniqueId('user');
            const db = eduInContext(testEnv, uid).firestore();
            await assertFails(db.collection('offers').doc(uniqueId('o1')).set(makeOfferDoc(uid, uid, uniqueId('lst'))));
            await assertFails(db.collection('offers').doc(uniqueId('o2')).set(makeOfferDoc(uid, uniqueId('s'), uniqueId('lst'), { offerPrice: 0 })));
            await assertFails(db.collection('offers').doc(uniqueId('o3')).set(makeOfferDoc(uid, uniqueId('s'), uniqueId('lst'), { offerPrice: -50 })));
        });

        it('T2-F10-02: forged buyerId or non-pending initial status fails PERMISSION_DENIED', async () => {
            const buyerId = uniqueId('buyer');
            const otherId = uniqueId('other');
            const sellerId = uniqueId('seller');
            const db = eduInContext(testEnv, buyerId).firestore();

            await assertFails(db.collection('offers').doc(uniqueId('o1')).set(makeOfferDoc(otherId, sellerId, uniqueId('lst'))));
            await assertFails(db.collection('offers').doc(uniqueId('o2')).set(makeOfferDoc(buyerId, sellerId, uniqueId('lst'), { status: 'accepted' })));
        });

        it('T2-F10-03: cross-role transitions (buyer sets accepted, seller sets withdrawn) fail PERMISSION_DENIED', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const offerId = uniqueId('off');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, uniqueId('lst')));
            });

            await assertFails(eduInContext(testEnv, buyerId).firestore().collection('offers').doc(offerId).update({ status: 'accepted' }));
            await assertFails(eduInContext(testEnv, sellerId).firestore().collection('offers').doc(offerId).update({ status: 'withdrawn' }));
        });

        it('T2-F10-04: post-terminal transitions (accepted->declined, declined->accepted, withdrawn->accepted) fail PERMISSION_DENIED', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const oAcc = uniqueId('acc');
            const oDec = uniqueId('dec');
            const oWit = uniqueId('wit');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(oAcc).set(makeOfferDoc(buyerId, sellerId, uniqueId('l1'), { status: 'accepted' }));
                await ctx.firestore().collection('offers').doc(oDec).set(makeOfferDoc(buyerId, sellerId, uniqueId('l2'), { status: 'declined' }));
                await ctx.firestore().collection('offers').doc(oWit).set(makeOfferDoc(buyerId, sellerId, uniqueId('l3'), { status: 'withdrawn' }));
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();
            await assertFails(sellerDb.collection('offers').doc(oAcc).update({ status: 'declined' }));
            await assertFails(sellerDb.collection('offers').doc(oDec).update({ status: 'accepted' }));
            await assertFails(sellerDb.collection('offers').doc(oWit).update({ status: 'accepted' }));
        });

        it('T2-F10-05: immutable fields (offerPrice, buyerId, sellerId) cannot change during update, and delete is denied', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const offerId = uniqueId('off');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, uniqueId('lst'), { offerPrice: 400 }));
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ status: 'accepted', offerPrice: 1 }));
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ buyerId: uniqueId('x') }));
            await assertFails(sellerDb.collection('offers').doc(offerId).delete());
        });
    });

    // =========================================================================
    // E2E-F11: Conversations & Messages Rules (10 cases)
    // =========================================================================
    describe('E2E-F11: Conversations & Messages rules', () => {
        it('T1-F11-01: campus user A creates conversation [A, B] and posts message', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            const listingId = uniqueId('lst');
            // D2: the conversation must be anchored to a real listing owned by B.
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(userB));
            });
            const dbA = eduInContext(testEnv, userA).firestore();

            await assertSucceeds(
                dbA.collection('conversations').doc(convId).set(makeConversationDoc([userA, userB], { listingId }))
            );
            await assertSucceeds(
                dbA.collection('conversations').doc(convId).collection('messages').doc(uniqueId('msg')).set(makeMessageDoc(userA, 'Hello B'))
            );
        });

        it('cross-hostel buyer cannot open a conversation when buyer profile and listing hostels differ', async () => {
            const seller = uniqueId('s');
            const sameHostelBuyer = uniqueId('b_same');
            const otherHostelBuyer = uniqueId('b_other');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(seller, { hostel: 'Vedavati' }));
                await ctx.firestore().collection('users').doc(sameHostelBuyer).set(makeUserDoc(sameHostelBuyer, { hostel: 'Vedavati' }));
                await ctx.firestore().collection('users').doc(otherHostelBuyer).set(makeUserDoc(otherHostelBuyer, { hostel: 'Ganga A' }));
            });

            await assertFails(
                eduInContext(testEnv, otherHostelBuyer)
                    .firestore()
                    .collection('conversations')
                    .doc(uniqueId('c_other'))
                    .set(makeConversationDoc([otherHostelBuyer, seller], { listingId }))
            );
            await assertSucceeds(
                eduInContext(testEnv, sameHostelBuyer)
                    .firestore()
                    .collection('conversations')
                    .doc(uniqueId('c_same'))
                    .set(makeConversationDoc([sameHostelBuyer, seller], { listingId }))
            );
        });

        it('D2-01: a seller cannot open a chat with an arbitrary user (no bid anchor)', async () => {
            const seller = uniqueId('s');
            const victim = uniqueId('v');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(seller));
            });
            const dbS = eduInContext(testEnv, seller).firestore();
            await assertFails(
                dbS.collection('conversations').doc(uniqueId('c')).set(
                    makeConversationDoc([seller, victim], { listingId })
                )
            );
        });

        it('D2-02: a buyer can only chat with the REAL seller of a real listing', async () => {
            const buyer = uniqueId('b');
            const seller = uniqueId('s');
            const other = uniqueId('o');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(seller));
            });
            const dbB = eduInContext(testEnv, buyer).firestore();

            // counterparty is not the listing's seller
            await assertFails(
                dbB.collection('conversations').doc(uniqueId('c1')).set(
                    makeConversationDoc([buyer, other], { listingId })
                )
            );
            // a conversation with no listing anchor at all
            await assertFails(
                dbB.collection('conversations').doc(uniqueId('c2')).set(
                    makeConversationDoc([buyer, seller])
                )
            );
            // the legitimate shape
            await assertSucceeds(
                dbB.collection('conversations').doc(uniqueId('c3')).set(
                    makeConversationDoc([buyer, seller], { listingId })
                )
            );
        });

        it('D6-01: a conversation with more than two participants is denied', async () => {
            const buyer = uniqueId('b');
            const seller = uniqueId('s');
            const third = uniqueId('t');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(seller));
            });
            const dbB = eduInContext(testEnv, buyer).firestore();
            await assertFails(
                dbB.collection('conversations').doc(uniqueId('c')).set(
                    makeConversationDoc([buyer, seller, third], { listingId })
                )
            );
        });

        it('T1-F11-02: both participants A and B can read conversation and messages', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            const msgId = uniqueId('msg');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
                await ctx.firestore().collection('conversations').doc(convId).collection('messages').doc(msgId).set(makeMessageDoc(userA, 'Hi'));
            });

            const dbB = eduInContext(testEnv, userB).firestore();
            await assertSucceeds(dbB.collection('conversations').doc(convId).get());
            await assertSucceeds(dbB.collection('conversations').doc(convId).collection('messages').doc(msgId).get());
        });

        it('T1-F11-03: non-participant campus user C is denied reading or posting in conversation', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const userC = uniqueId('c');
            const convId = uniqueId('conv');
            const msgId = uniqueId('msg');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
                await ctx.firestore().collection('conversations').doc(convId).collection('messages').doc(msgId).set(makeMessageDoc(userA, 'Secret'));
            });

            const dbC = eduInContext(testEnv, userC).firestore();
            await assertFails(dbC.collection('conversations').doc(convId).get());
            await assertFails(dbC.collection('conversations').doc(convId).collection('messages').doc(msgId).get());
            await assertFails(
                dbC.collection('conversations').doc(convId).collection('messages').doc(uniqueId('m')).set(makeMessageDoc(userC, 'Intrude'))
            );
        });

        it('T1-F11-04: participant posting message with forged senderId != uid is denied', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
            });

            await assertFails(
                eduInContext(testEnv, userB)
                    .firestore()
                    .collection('conversations')
                    .doc(convId)
                    .collection('messages')
                    .doc(uniqueId('m'))
                    .set(makeMessageDoc(userA, 'Spoofed sender'))
            );
        });

        it('T1-F11-05: messages are append-only and conversations cannot be deleted', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            const msgId = uniqueId('msg');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
                await ctx.firestore().collection('conversations').doc(convId).collection('messages').doc(msgId).set(makeMessageDoc(userA, 'Immutable'));
            });

            const dbA = eduInContext(testEnv, userA).firestore();
            await assertFails(dbA.collection('conversations').doc(convId).collection('messages').doc(msgId).update({ text: 'Edited' }));
            await assertFails(dbA.collection('conversations').doc(convId).collection('messages').doc(msgId).delete());
            await assertFails(dbA.collection('conversations').doc(convId).delete());
        });

        it('T2-F11-01: conversation with < 2 participants or caller absent from participantIds fails', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const userC = uniqueId('c');
            const dbA = eduInContext(testEnv, userA).firestore();

            await assertFails(dbA.collection('conversations').doc(uniqueId('c1')).set(makeConversationDoc([userA])));
            await assertFails(dbA.collection('conversations').doc(uniqueId('c2')).set(makeConversationDoc([userB, userC])));
        });

        it('T2-F11-02: message text length boundaries (1 & 4000 succeed; 0 & 4001 fail)', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
            });

            const msgs = eduInContext(testEnv, userA).firestore().collection('conversations').doc(convId).collection('messages');
            await assertSucceeds(msgs.doc(uniqueId('m1')).set(makeMessageDoc(userA, 'a')));
            await assertSucceeds(msgs.doc(uniqueId('m4k')).set(makeMessageDoc(userA, 'x'.repeat(4000))));
            await assertFails(msgs.doc(uniqueId('m0')).set(makeMessageDoc(userA, '')));
            await assertFails(msgs.doc(uniqueId('m4001')).set(makeMessageDoc(userA, 'x'.repeat(4001))));
        });

        it('T2-F11-03: non-string message text or missing senderId fails PERMISSION_DENIED', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const convId = uniqueId('conv');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
            });

            const msgs = eduInContext(testEnv, userA).firestore().collection('conversations').doc(convId).collection('messages');
            await assertFails(msgs.doc(uniqueId('bad1')).set({ senderId: userA, text: 12345 }));
            await assertFails(msgs.doc(uniqueId('bad2')).set({ text: 'no sender' }));
        });

        it('T2-F11-04: participant cannot mutate participantIds on conversation update', async () => {
            const userA = uniqueId('a');
            const userB = uniqueId('b');
            const userC = uniqueId('c');
            const convId = uniqueId('conv');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('conversations').doc(convId).set(makeConversationDoc([userA, userB]));
            });

            const dbA = eduInContext(testEnv, userA).firestore();
            await assertSucceeds(dbA.collection('conversations').doc(convId).update({ lastMessage: 'Updated preview' }));
            await assertFails(dbA.collection('conversations').doc(convId).update({ participantIds: [userA, userB, userC] }));
        });

        it('T2-F11-05: posting message to non-existent parent conversationId fails closed', async () => {
            const userA = uniqueId('a');
            await assertFails(
                eduInContext(testEnv, userA)
                    .firestore()
                    .collection('conversations')
                    .doc(uniqueId('nonexistent'))
                    .collection('messages')
                    .doc(uniqueId('m'))
                    .set(makeMessageDoc(userA, 'Orphan'))
            );
        });
    });

    // =========================================================================
    // E2E-F12: Consents & Subscribers Rules (10 cases)
    // =========================================================================
    describe('E2E-F12: Consents & Subscribers rules', () => {
        it('T1-F12-01: signed-in user without a verified campus token can create and read own /consents/{uid}', async () => {
            const uid = uniqueId('preclaim');
            const db = nonEduInContext(testEnv, uid, 'x@college.edu.in').firestore();
            await assertSucceeds(db.collection('consents').doc(uid).set(makeConsentDoc()));
            const snap = await assertSucceeds(db.collection('consents').doc(uid).get());
            expect(snap.exists).toBe(true);
        });

        it('T1-F12-02: other verified campus user cannot read or write /consents/{otherUid}', async () => {
            const uidA = uniqueId('a');
            const uidB = uniqueId('b');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('consents').doc(uidA).set(makeConsentDoc());
            });

            const dbB = eduInContext(testEnv, uidB).firestore();
            await assertFails(dbB.collection('consents').doc(uidA).get());
            await assertFails(dbB.collection('consents').doc(uidA).set(makeConsentDoc()));
        });

        it('T1-F12-03: /consents/{uid} cannot be deleted even by owner', async () => {
            const uid = uniqueId('owner');
            const db = eduInContext(testEnv, uid).firestore();
            await assertSucceeds(db.collection('consents').doc(uid).set(makeConsentDoc()));
            await assertFails(db.collection('consents').doc(uid).delete());
        });

        it('T1-F12-04: campus user can create /subscribers/{id} with valid .edu.in email', async () => {
            const uid = uniqueId('sub');
            const db = eduInContext(testEnv, uid).firestore();
            await assertSucceeds(
                db.collection('subscribers').doc(uniqueId('subdoc')).set({ email: `${uid}@college.edu.in`, createdAt: new Date() })
            );
        });

        it('T1-F12-05: /subscribers is write-only (no read/update/delete) and rejects non-campus email', async () => {
            const uid = uniqueId('sub');
            const subId = uniqueId('subdoc');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('subscribers').doc(subId).set({ email: 'student@college.edu.in' });
            });

            const db = eduInContext(testEnv, uid).firestore();
            await assertFails(db.collection('subscribers').get());
            await assertFails(db.collection('subscribers').doc(subId).update({ email: 'other@college.edu.in' }));
            await assertFails(db.collection('subscribers').doc(subId).delete());
            await assertFails(db.collection('subscribers').doc(uniqueId('bad')).set({ email: 'outsider@gmail.com' }));
        });

        it('T2-F12-01: unauthenticated access to /consents/{uid} is denied', async () => {
            const uid = uniqueId('u');
            const db = unauthContext(testEnv).firestore();
            await assertFails(db.collection('consents').doc(uid).get());
            await assertFails(db.collection('consents').doc(uid).set(makeConsentDoc()));
        });

        it('T2-F12-02: pre-claim user can update own /consents/{uid} to newer legal version', async () => {
            const uid = uniqueId('u');
            const db = nonEduInContext(testEnv, uid, 'x@college.edu.in').firestore();
            await assertSucceeds(db.collection('consents').doc(uid).set(makeConsentDoc({ termsVersion: '2026-04-12' })));
            // D4: re-consent must carry a fresh server timestamp, exactly like
            // the real gate does — it cannot rewrite the old acceptance time.
            await assertSucceeds(
                db.collection('consents').doc(uid).set(
                    makeConsentDoc({ termsVersion: '2026-11-01', privacyVersion: '2026-11-01', method: 'existing-user' })
                )
            );
            // A rewrite that reuses a stale timestamp is refused.
            await assertFails(
                db.collection('consents').doc(uid).update({ termsVersion: '2026-12-01', acceptedAt: new Date('1999-01-01') })
            );
        });

        it('T2-F12-03: /subscribers rule regex rejects uppercase @college.EDU.IN while lowercase .edu.in succeeds', async () => {
            const uid = uniqueId('sub');
            const db = eduInContext(testEnv, uid).firestore();
            await assertFails(db.collection('subscribers').doc(uniqueId('up')).set({ email: 'STUDENT@college.EDU.IN' }));
            await assertSucceeds(db.collection('subscribers').doc(uniqueId('lo')).set({ email: `${uid}@college.edu.in` }));
        });

        it('FIX20: /subscribers create cannot subscribe another campus address', async () => {
            const uid = uniqueId('sub');
            const db = eduInContext(testEnv, uid).firestore();
            await assertFails(
                db.collection('subscribers').doc(uniqueId('other')).set({ email: 'someone-else@college.edu.in' })
            );
            await assertSucceeds(
                db.collection('subscribers').doc(uniqueId('own')).set({ email: `${uid}@college.edu.in` })
            );
        });

        it('T2-F12-04: /subscribers rejects spoofed domains and empty email', async () => {
            const uid = uniqueId('sub');
            const db = eduInContext(testEnv, uid).firestore();
            for (const bad of ['a.edu.in.evil.com', 'a@evil-edu.in', '']) {
                await assertFails(db.collection('subscribers').doc(uniqueId('bad')).set({ email: bad }));
            }
        });

        it('T2-F12-05: creator cannot read back own /subscribers doc immediately after creation', async () => {
            const uid = uniqueId('sub');
            const subId = uniqueId('subdoc');
            const db = eduInContext(testEnv, uid).firestore();
            await assertSucceeds(db.collection('subscribers').doc(subId).set({ email: `${uid}@college.edu.in` }));
            await assertFails(db.collection('subscribers').doc(subId).get());
        });
    });

    // =========================================================================
    // Hardened Rules Cross-Collection Baseline (/users, /publicProfiles, /reviews, /bids, catch-all)
    // =========================================================================
    describe('Hardened rules baseline checks (/users, /publicProfiles, /reviews, /bids, catch-all)', () => {
        it('FR-BASE-01: /users/{uid} allows owner campus read/create/update and denies cross-user read/update and owner delete', async () => {
            const uA = uniqueId('a');
            const uB = uniqueId('b');
            const dbA = eduInContext(testEnv, uA).firestore();
            const dbB = eduInContext(testEnv, uB).firestore();

            // F8: reputation fields are server-owned — a create must be neutral.
            await assertSucceeds(dbA.collection('users').doc(uA).set(makeUserDoc(uA, { isVerified: false })));
            const uV = uniqueId('v');
            const uR = uniqueId('r');
            await assertFails(eduInContext(testEnv, uV).firestore().collection('users').doc(uV).set(makeUserDoc(uV, { isVerified: true })));
            await assertFails(eduInContext(testEnv, uR).firestore().collection('users').doc(uR).set(makeUserDoc(uR, { rating: 5 })));
            await assertSucceeds(dbA.collection('users').doc(uA).get());
            await assertSucceeds(dbA.collection('users').doc(uA).update({ bio: 'Updated' }));
            // F8: cannot forge rating/totalReviews/isVerified on update.
            await assertFails(dbA.collection('users').doc(uA).update({ rating: 4.9 }));
            await assertFails(dbA.collection('users').doc(uA).update({ totalReviews: 100 }));
            await assertFails(dbA.collection('users').doc(uA).update({ isVerified: true }));
            await assertFails(dbA.collection('users').doc(uA).delete());
            await assertFails(dbB.collection('users').doc(uA).get());
            await assertFails(dbB.collection('users').doc(uA).update({ bio: 'Hijacked' }));
        });

        it('FR-BASE-02: /publicProfiles/{uid} allows campus read and owner writes with valid fields; denies unauth/non-campus read, forged fields, and other-user writes', async () => {
            const uA = uniqueId('a');
            const uB = uniqueId('b');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('publicProfiles').doc(uA).set({
                    name: 'Public A',
                    avatar: '',
                    university: 'Campus Member',
                });
            });

            await assertSucceeds(eduInContext(testEnv, uB).firestore().collection('publicProfiles').doc(uA).get());
            await assertFails(unauthContext(testEnv).firestore().collection('publicProfiles').doc(uA).get());
            await assertFails(nonEduInContext(testEnv, 'ext').firestore().collection('publicProfiles').doc(uA).get());

            // Spark-only: the owner writes their own public profile at save
            // time (no trigger). Valid fields succeed. The rules allow any
            // university string (the client always writes 'campus University
            // AP'); only the key set and the field shapes are enforced.
            const dbA = eduInContext(testEnv, uA).firestore();
            await assertSucceeds(dbA.collection('publicProfiles').doc(uA).set({
                name: 'Real Name',
                avatar: '',
                university: 'Campus Member',
            }));
            // Forged reputation fields are denied.
            await assertFails(dbA.collection('publicProfiles').doc(uA).set({
                name: 'Forge',
                avatar: '',
                university: 'Campus Member',
                rating: 5,
                totalReviews: 99,
            }));
            // Another user cannot write this profile.
            await assertFails(eduInContext(testEnv, uB).firestore().collection('publicProfiles').doc(uA).set({
                name: 'Forge',
                avatar: '',
                university: 'Campus Member',
            }));
        });

        it('FR-BASE-03: /reviews/{id} enforces campus, reviewerId == uid, targetUserId != uid, rating 1..5, immutability', async () => {
            const r = uniqueId('rev');
            const t = uniqueId('tgt');
            const lst = uniqueId('revlst');
            const lst2 = uniqueId('revlst');
            const lst3 = uniqueId('revlst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                const sold = { status: 'sold', soldToId: r, soldToName: 'Buyer', soldPrice: 100 };
                await ctx.firestore().collection('listings').doc(lst).set(makeListingDoc(t, sold));
                await ctx.firestore().collection('listings').doc(lst2).set(makeListingDoc(t, sold));
                await ctx.firestore().collection('listings').doc(lst3).set(makeListingDoc(r, sold));
            });
            const dbR = eduInContext(testEnv, r).firestore();
            const revId = `${r}_${t}_${lst}`;

            await assertSucceeds(dbR.collection('reviews').doc(revId).set(makeReviewDoc(r, t, lst, { rating: 5 })));
            await assertFails(dbR.collection('reviews').doc(revId).update({ rating: 1 }));
            await assertFails(dbR.collection('reviews').doc(revId).delete());
            // self-review: the target is the caller
            await assertFails(dbR.collection('reviews').doc(`${r}_${r}_${lst3}`).set(makeReviewDoc(r, r, lst3)));
            // out-of-range rating on an otherwise valid sale
            await assertFails(dbR.collection('reviews').doc(`${r}_${t}_${lst2}`).set(makeReviewDoc(r, t, lst2, { rating: 99 })));
        });

        it('D3-01: a second review for the same sale is denied, and a review without a real sale is denied', async () => {
            const r = uniqueId('rev');
            const t = uniqueId('tgt');
            const lst = uniqueId('revlst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(lst).set(
                    makeListingDoc(t, { status: 'sold', soldToId: r, soldToName: 'Buyer', soldPrice: 100 })
                );
            });
            const dbR = eduInContext(testEnv, r).firestore();
            await assertSucceeds(dbR.collection('reviews').doc(`${r}_${t}_${lst}`).set(makeReviewDoc(r, t, lst, { rating: 5 })));
            // same (reviewer, target, listing) -> update -> denied
            await assertFails(dbR.collection('reviews').doc(`${r}_${t}_${lst}`).set(makeReviewDoc(r, t, lst, { rating: 1 })));
            // no completed sale on this listing id
            await assertFails(dbR.collection('reviews').doc(`${r}_${t}_${uniqueId('ghost')}`).set(makeReviewDoc(r, t, uniqueId('ghost'))));
        });

        it('D1-01 / D5-01 / D7-01: listing create rejects injected bookkeeping, non-active status, and oversized fields', async () => {
            const seller = uniqueId('s');
            const db = eduInContext(testEnv, seller).firestore();

            await assertFails(
                db.collection('listings').doc(uniqueId('l')).set(
                    makeListingDoc(seller, { soldPrice: 1, soldToId: 'victim', soldToName: 'Victim' })
                )
            );
            await assertFails(
                db.collection('listings').doc(uniqueId('l')).set(
                    makeListingDoc(seller, { isAuction: true, currentBid: 999999, bidCount: 7 })
                )
            );
            await assertFails(
                db.collection('listings').doc(uniqueId('l')).set(makeListingDoc(seller, { status: 'sold' }))
            );
            await assertFails(
                db.collection('listings').doc(uniqueId('l')).set(
                    makeListingDoc(seller, { description: 'A'.repeat(4001) })
                )
            );
            await assertSucceeds(db.collection('listings').doc(uniqueId('l')).set(makeListingDoc(seller)));

            // D5: a client can never move a listing into a terminal sale state
            const soldId = uniqueId('sold');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(soldId).set(
                    makeListingDoc(seller, { status: 'sold', soldToId: 'b', soldToName: 'B', soldPrice: 5 })
                );
            });
            await assertFails(db.collection('listings').doc(soldId).update({ status: 'active' }));
        });

        it('FR-BASE-04: /bids/{id} is readable only by the bidder and the listing seller; ALL client writes denied', async () => {
            const seller = uniqueId('s');
            const buyer = uniqueId('b');
            const third = uniqueId('c');
            const bidId = uniqueId('bid');
            const listingId = uniqueId('l');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(seller));
                await ctx.firestore().collection('bids').doc(bidId).set({
                    listingId,
                    sellerId: seller, // denormalized by the placeBid transaction
                    bidderId: buyer,
                    amount: 500,
                    createdAt: new Date(),
                });
            });

            // F2: scoped read — bidder OK, listing seller OK, other campus users denied.
            await assertSucceeds(eduInContext(testEnv, buyer).firestore().collection('bids').doc(bidId).get());
            await assertSucceeds(eduInContext(testEnv, seller).firestore().collection('bids').doc(bidId).get());
            await assertFails(eduInContext(testEnv, third).firestore().collection('bids').doc(bidId).get());
            await assertFails(unauthContext(testEnv).firestore().collection('bids').doc(bidId).get());
            await assertFails(nonEduInContext(testEnv, 'ext').firestore().collection('bids').doc(bidId).get());
            await assertFails(
                eduInContext(testEnv, buyer).firestore().collection('bids').doc(uniqueId('newbid')).set({
                    listingId,
                    bidderId: buyer,
                    amount: 600,
                    createdAt: new Date(),
                })
            );
            await assertFails(eduInContext(testEnv, buyer).firestore().collection('bids').doc(bidId).update({ amount: 9999 }));
            await assertFails(eduInContext(testEnv, seller).firestore().collection('bids').doc(bidId).delete());
        });

        it('FR-BASE-05: catch-all /{document=**} denies arbitrary unmatched collections', async () => {
            const db = eduInContext(testEnv, uniqueId('eduIn')).firestore();
            await assertFails(db.collection('adminSecrets').doc('config').get());
            await assertFails(db.collection('adminSecrets').doc('config').set({ key: '123' }));
            await assertFails(db.collection('auditLogs').doc('log1').set({ event: 'fake' }));
        });

        it('FR-BASE-06: unverified authenticated user (email_verified false) is denied across all campus-gated collections', async () => {
            const uid = uniqueId('unverified');
            const db = unverifiedEduInContext(testEnv, uid, 'student@college.edu.in').firestore();
            // Fix 17: /users create now requires the verified edu.in gate
            // too. The app creates the profile after verification, so an
            // unverified user has no profile doc at all until they verify.
            await assertFails(db.collection('users').doc(uid).set(makeUserDoc(uid)));
            await assertFails(db.collection('users').doc(uid).get());
            await assertFails(db.collection('publicProfiles').doc(uid).get());
            await assertFails(db.collection('listings').get());
            await assertFails(db.collection('offers').doc(uniqueId('o')).set(makeOfferDoc(uid, 's', 'l')));
            await assertFails(db.collection('reviews').doc(uniqueId('r')).set(makeReviewDoc(uid, 's', 'l')));
            await assertFails(db.collection('conversations').doc(uniqueId('c')).set(makeConversationDoc([uid, 's'])));
            await assertFails(db.collection('bids').get());
            await assertFails(db.collection('subscribers').doc(uniqueId('sub')).set({ email: 'student@college.edu.in' }));
        });
    });

    // =========================================================================
    // Round-2 loophole regressions (F1 retarget, F4 bookkeeping, F5 transitions)
    // =========================================================================
    describe('Round-2 loophole regressions (F1 / F4 / F5)', () => {
        it('F5: listing status transitions active<->paused succeed for the owner', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            const db = eduInContext(testEnv, sellerId).firestore();
            await assertSucceeds(db.collection('listings').doc(listingId).set(makeListingDoc(sellerId)));

            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'paused' }));
            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'active' }));
            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'paused' }));
            // D5: sold/rented are written only by acceptOffer / sellToBidder.
            await assertFails(db.collection('listings').doc(listingId).update({ status: 'sold' }));
            // …but a listing can still be retired.
            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'deleted' }));
        });

        it('F5: a non-owner cannot pause a listing; paused is not a legal create status for others', async () => {
            const sellerId = uniqueId('seller');
            const otherId = uniqueId('other');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            const otherDb = eduInContext(testEnv, otherId).firestore();
            await assertFails(otherDb.collection('listings').doc(listingId).update({ status: 'paused' }));
        });

        it('F4: listing bookkeeping fields are frozen for the owner (Admin SDK only)', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            const db = eduInContext(testEnv, sellerId).firestore();
            await assertFails(db.collection('listings').doc(listingId).update({ currentBid: 999999 }));
            await assertFails(db.collection('listings').doc(listingId).update({ currentBidderId: sellerId }));
            await assertFails(db.collection('listings').doc(listingId).update({ currentBidderName: 'Fake' }));
            await assertFails(db.collection('listings').doc(listingId).update({ bidCount: 42 }));
            await assertFails(db.collection('listings').doc(listingId).update({ soldToId: 'rival' }));
            await assertFails(db.collection('listings').doc(listingId).update({ soldToName: 'Rival' }));
            await assertFails(db.collection('listings').doc(listingId).update({ soldPrice: 1 }));
            await assertFails(db.collection('listings').doc(listingId).update({ auctionEndTime: new Date(0) }));
        });

        it('F4: price is editable while bidCount is 0, frozen once bids exist', async () => {
            const sellerId = uniqueId('seller');
            const listingId = uniqueId('lst');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
            });

            const db = eduInContext(testEnv, sellerId).firestore();
            // No bids yet — the owner may reprice.
            await assertSucceeds(db.collection('listings').doc(listingId).update({ price: 750 }));

            // Simulate the transaction having recorded bids.
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).update({ bidCount: 2, currentBid: 600 });
            });

            await assertFails(db.collection('listings').doc(listingId).update({ price: 999999 }));
            await assertFails(db.collection('listings').doc(listingId).update({ startingBid: 1 }));
            // Non-terminal status changes are still allowed while bids exist.
            await assertSucceeds(db.collection('listings').doc(listingId).update({ status: 'paused' }));
            // D5: a client cannot close the sale itself.
            await assertFails(db.collection('listings').doc(listingId).update({ status: 'sold' }));
        });

        it('F1: a pending offer cannot be retargeted to another listing or rewritten in place', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const listingId = uniqueId('l1');
            const otherListingId = uniqueId('l2');
            const offerId = uniqueId('off');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(makeListingDoc(sellerId));
                await ctx.firestore().collection('listings').doc(otherListingId).set(makeListingDoc(sellerId));
                await ctx.firestore().collection('offers').doc(offerId).set(makeOfferDoc(buyerId, sellerId, listingId));
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ listingId: otherListingId }));
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ listingTitle: 'Totally different item' }));
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ offerPrice: 1 }));
            await assertFails(sellerDb.collection('offers').doc(offerId).update({ message: 'Rewritten message' }));
        });

        it('F5: offers can never be re-pending once terminal, and roles are enforced per transition', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const o1 = uniqueId('acc');
            const o2 = uniqueId('dec');
            const o3 = uniqueId('wdr');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('offers').doc(o1).set(makeOfferDoc(buyerId, sellerId, uniqueId('l')));
                await ctx.firestore().collection('offers').doc(o2).set(makeOfferDoc(buyerId, sellerId, uniqueId('l')));
                await ctx.firestore().collection('offers').doc(o3).set(makeOfferDoc(buyerId, sellerId, uniqueId('l')));
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();
            const buyerDb = eduInContext(testEnv, buyerId).firestore();
            await assertSucceeds(sellerDb.collection('offers').doc(o1).update({ status: 'accepted' }));
            await assertFails(sellerDb.collection('offers').doc(o1).update({ status: 'pending' }));
            await assertSucceeds(sellerDb.collection('offers').doc(o2).update({ status: 'declined' }));
            // Buyer cannot decline; seller cannot withdraw.
            await assertFails(buyerDb.collection('offers').doc(o2).update({ status: 'declined' }));
            await assertSucceeds(buyerDb.collection('offers').doc(o3).update({ status: 'withdrawn' }));
            await assertFails(sellerDb.collection('offers').doc(o3).update({ status: 'withdrawn' }));
        });

        it('D5: a listing sale update must reference the real accepted offer (saleOfferId) or the real winning bid (saleBidId)', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const listingId = uniqueId('lst');
            const offerId = uniqueId('off');
            const bidListingId = uniqueId('blst');
            const bidId = uniqueId('bid');
            const otherListingId = uniqueId('olst');
            const otherOfferId = uniqueId('ooff');
            const thirdListingId = uniqueId('tlst');
            const thirdOfferId = uniqueId('toff');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(listingId).set(
                    makeListingDoc(sellerId, { isAuction: false, price: 500, quantity: 1, available: 1, buyers: [] })
                );
                await ctx.firestore().collection('offers').doc(offerId).set(
                    makeOfferDoc(buyerId, sellerId, listingId, { offerPrice: 450, buyerName: 'Buyer Student' })
                );
                await ctx.firestore().collection('listings').doc(bidListingId).set(
                    makeAuctionListingDoc(sellerId, { startingBid: 400, quantity: 1, available: 1, buyers: [] })
                );
                await ctx.firestore().collection('bids').doc(bidId).set({
                    listingId: bidListingId,
                    sellerId,
                    bidderId: buyerId,
                    bidderName: 'Buyer Student',
                    amount: 600,
                    createdAt: new Date(),
                });
                // A second listing + offer, used to prove a sale cannot point
                // at another listing's offer.
                await ctx.firestore().collection('listings').doc(otherListingId).set(
                    makeListingDoc(sellerId, { isAuction: false, price: 700, quantity: 1, available: 1, buyers: [] })
                );
                await ctx.firestore().collection('offers').doc(otherOfferId).set(
                    makeOfferDoc(buyerId, sellerId, otherListingId, { offerPrice: 650, buyerName: 'Buyer Student' })
                );
                // A third listing + offer, used to prove a sale cannot point
                // at another listing's (still pending) offer.
                await ctx.firestore().collection('listings').doc(thirdListingId).set(
                    makeListingDoc(sellerId, { isAuction: false, price: 800, quantity: 1, available: 1, buyers: [] })
                );
                await ctx.firestore().collection('offers').doc(thirdOfferId).set(
                    makeOfferDoc(buyerId, sellerId, thirdListingId, { offerPrice: 750, buyerName: 'Buyer Student' })
                );
            });

            const sellerDb = eduInContext(testEnv, sellerId).firestore();

            // 1. The proper transaction flow: offer -> accepted AND listing ->
            // sold with the matching saleOfferId, in one batch, succeeds.
            const batch1 = sellerDb.batch();
            batch1.update(sellerDb.collection('offers').doc(offerId), { status: 'accepted' });
            batch1.update(sellerDb.collection('listings').doc(listingId), {
                status: 'sold',
                soldToId: buyerId,
                soldToName: 'Buyer Student',
                soldPrice: 450,
                saleOfferId: offerId,
                saleBidId: '',
                available: 0,
                buyers: [buyerId],
                consumedSaleIds: [offerId],
            });
            await assertSucceeds(batch1.commit());

            // 2. A sale pointing at a nonexistent offer fails.
            await assertFails(
                sellerDb.collection('listings').doc(otherListingId).update({
                    status: 'sold',
                    soldToId: buyerId,
                    soldToName: 'Buyer Student',
                    soldPrice: 650,
                    saleOfferId: uniqueId('ghost_offer'),
                    saleBidId: '',
                    available: 0,
                    buyers: [buyerId],
                })
            );

            // 3. A sale pointing at ANOTHER listing's (still pending) offer fails.
            await assertFails(
                sellerDb.collection('listings').doc(otherListingId).update({
                    status: 'sold',
                    soldToId: buyerId,
                    soldToName: 'Buyer Student',
                    soldPrice: 750,
                    saleOfferId: thirdOfferId,
                    saleBidId: '',
                    available: 0,
                    buyers: [buyerId],
                })
            );

            // 4. A sale with BOTH saleOfferId and saleBidId set fails.
            await assertFails(
                sellerDb.collection('listings').doc(otherListingId).update({
                    status: 'sold',
                    soldToId: buyerId,
                    soldToName: 'Buyer Student',
                    soldPrice: 650,
                    saleOfferId: otherOfferId,
                    saleBidId: bidId,
                    available: 0,
                    buyers: [buyerId],
                })
            );

            // 5. A sale via the winning bid (saleBidId) succeeds.
            await assertSucceeds(
                sellerDb.collection('listings').doc(bidListingId).update({
                    status: 'sold',
                    soldToId: buyerId,
                    soldToName: 'Buyer Student',
                    soldPrice: 600,
                    saleOfferId: '',
                    saleBidId: bidId,
                    available: 0,
                    buyers: [buyerId],
                    consumedSaleIds: [bidId],
                })
            );
        });

        it('F2: a bid create requires a live Timestamp auction window (ISO strings are not Timestamps)', async () => {
            const sellerId = uniqueId('seller');
            const buyerId = uniqueId('buyer');
            const liveId = uniqueId('live');
            const isoId = uniqueId('iso');
            await testEnv.withSecurityRulesDisabled(async (ctx) => {
                await ctx.firestore().collection('listings').doc(liveId).set(
                    makeAuctionListingDoc(sellerId, {
                        auctionStartTime: new Date(Date.now() - 60_000),
                        auctionEndTime: new Date(Date.now() + 3600_000),
                        startingBid: 500,
                    })
                );
                await ctx.firestore().collection('listings').doc(isoId).set(
                    makeAuctionListingDoc(sellerId, {
                        auctionStartTime: new Date(Date.now() - 60_000).toISOString(),
                        auctionEndTime: new Date(Date.now() + 3600_000).toISOString(),
                        startingBid: 500,
                    })
                );
            });

            // The window is enforced on the /bids create rule (the listing
            // bidUpdate only validates the bookkeeping shape). A live
            // Timestamp window accepts the bid; an ISO-string window does not.
            const buyerDb = eduInContext(testEnv, buyerId).firestore();
            await assertSucceeds(
                buyerDb.collection('bids').doc(uniqueId('bid')).set({
                    listingId: liveId,
                    sellerId,
                    bidderId: buyerId,
                    bidderName: 'Buyer Student',
                    amount: 600,
                    createdAt: serverTimestamp(),
                })
            );
            await assertFails(
                buyerDb.collection('bids').doc(uniqueId('bid')).set({
                    listingId: isoId,
                    sellerId,
                    bidderId: buyerId,
                    bidderName: 'Buyer Student',
                    amount: 600,
                    createdAt: serverTimestamp(),
                })
            );
        });
    });
});
