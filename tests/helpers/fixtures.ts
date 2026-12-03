import { randomUUID } from 'node:crypto';
import { serverTimestamp } from 'firebase/firestore';
import type { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

export function uniqueId(prefix = 'id'): string {
    return `${prefix}_${randomUUID().slice(0, 8)}`;
}

/**
 * D3: reviews are keyed by a derived id (reviewer_target_listing) so that a
 * second review for the same pair is an update — which the rules deny.
 */
export function reviewDocId(reviewerId: string, targetUserId: string, listingId: string): string {
    return `${reviewerId}_${targetUserId}_${listingId}`;
}

export interface UserFixture {
    name: string;
    email: string;
    avatar: string;
    university: string;
    hostel?: string;
    roomNumber?: string;
    phone?: string;
    department?: string;
    year?: string;
    bio: string;
    isVerified: boolean;
    rating: number;
    totalReviews: number;
    listings: string[];
    wishlist: string[];
    createdAt: Date | string;
}

export function makeUserDoc(uid: string, overrides: Partial<UserFixture> = {}): UserFixture {
    return {
        name: `Student ${uid.slice(0, 6)}`,
        email: `${uid}@college.edu.in`,
        avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(uid)}`,
        university: 'Campus Member',
        hostel: 'Vedavati',
        roomNumber: 'B-412',
        phone: '9876543210',
        department: 'CSE',
        year: '2028',
        bio: 'Campus seller & renter',
        // F8: reputation is derived at read time from the reviews collection
        // (getDerivedRating) — there is no stored aggregate and no server
        // recompute on Spark. A client-created users doc must be neutral
        // (isVerified false, rating 0).
        isVerified: false,
        rating: 0,
        totalReviews: 0,
        listings: [],
        wishlist: [],
        createdAt: new Date(),
        ...overrides,
    };
}

export interface ListingFixture {
    title: string;
    description: string;
    images: string[];
    category: string;
    itemType: 'perishable' | 'non-perishable';
    condition: 'like-new' | 'good' | 'fair' | 'well-used';
    listingType: 'rent' | 'sale' | 'both';
    price: number;
    sellerId: string;
    hostel?: string;
    sellerName: string;
    sellerPhone?: string;
    sellerAvatar: string;
    sellerUniversity: string;
    sellerRating: number;
    status: 'active' | 'sold' | 'rented' | 'deleted' | 'paused';
    views: number;
    likes: number;
    createdAt: Date | string;
    updatedAt: Date | string;
    isAuction?: boolean;
    auctionStartTime?: Date | AdminTimestamp | string;
    auctionEndTime?: Date | AdminTimestamp | string;
    startingBid?: number;
    currentBid?: number;
    currentBidderId?: string;
    currentBidderName?: string;
    bidCount?: number;
    rentalDuration?: 'day' | 'week' | 'month';
    deposit?: number;
    soldToId?: string;
    soldToName?: string;
    soldPrice?: number;
    quantity?: number;
    available?: number;
    buyers?: string[];
    saleOfferId?: string;
    saleBidId?: string;
    consumedSaleIds?: string[];
}

export function makeListingDoc(
    sellerId: string,
    overrides: Partial<ListingFixture> = {}
): ListingFixture {
    const now = new Date();
    return {
        title: `Scientific Calculator ${uniqueId('item')}`,
        description: 'Well-maintained campus item ready for handover at Campus.',
        images: ['https://res.cloudinary.com/pkezloez/image/upload/v1/sample.jpg'],
        category: 'electronics',
        itemType: 'non-perishable',
        condition: 'good',
        listingType: 'sale',
        price: 500,
        sellerId,
        hostel: 'Vedavati',
        sellerName: `Student ${sellerId.slice(0, 6)}`,
        sellerAvatar: 'https://api.dicebear.com/7.x/initials/svg?seed=Seller',
        sellerUniversity: 'Campus Member',
        sellerPhone: '9876543210',
        sellerRating: 0,
        status: 'active',
        views: 0,
        likes: 0,
        createdAt: now,
        updatedAt: now,
        isAuction: false,
        // Inventory (matches what src/lib/listings.ts writes at create):
        // quantity is bounded, available starts == quantity, buyers starts empty.
        quantity: 1,
        available: 1,
        buyers: [],
        consumedSaleIds: [],
        ...overrides,
    };
}

export function makeAuctionListingDoc(
    sellerId: string,
    overrides: Partial<ListingFixture> = {}
): ListingFixture {
    const nowMs = Date.now();
    return makeListingDoc(sellerId, {
        title: `Auction Headphones ${uniqueId('auc')}`,
        price: 1000,
        isAuction: true,
        // Spark-only: auction times are Firestore Timestamps. A Date is
        // converted to a Timestamp by both the Admin SDK and the client SDK
        // when written; an ISO string would stay a string and the bid rules
        // (which compare against request.time) would reject every bid.
        auctionStartTime: new Date(nowMs - 60 * 60 * 1000),
        auctionEndTime: new Date(nowMs + 24 * 60 * 60 * 1000),
        startingBid: 500,
        bidCount: 0,
        ...overrides,
    });
}

export interface OfferFixture {
    listingId: string;
    listingTitle: string;
    buyerId: string;
    buyerName: string;
    buyerAvatar: string;
    sellerId: string;
    sellerName: string;
    offerPrice: number;
    message: string;
    isRental: boolean;
    rentalStartDate?: string;
    rentalEndDate?: string;
    rentalDays?: number;
    status: string;
    createdAt: Date | string;
    updatedAt: Date | string;
}

export function makeOfferDoc(
    buyerId: string,
    sellerId: string,
    listingId: string,
    overrides: Partial<OfferFixture> = {}
): OfferFixture {
    const now = new Date();
    return {
        listingId,
        listingTitle: 'Campus Item',
        buyerId,
        buyerName: 'Buyer Student',
        buyerAvatar: '',
        sellerId,
        sellerName: 'Seller Student',
        offerPrice: 450,
        message: 'Can pick up from Vedavati today.',
        isRental: false,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        ...overrides,
    };
}

export interface ReviewFixture {
    listingId: string;
    reviewerId: string;
    reviewerName: string;
    reviewerAvatar: string;
    targetUserId: string;
    rating: number;
    comment: string;
    createdAt: Date | string;
}

export function makeReviewDoc(
    reviewerId: string,
    targetUserId: string,
    listingId: string,
    overrides: Partial<ReviewFixture> = {}
): ReviewFixture {
    return {
        listingId,
        reviewerId,
        reviewerName: 'Reviewer Student',
        reviewerAvatar: '',
        targetUserId,
        rating: 5,
        comment: 'Smooth campus handover!',
        // D3: the rule requires createdAt == request.time.
        createdAt: serverTimestamp(),
        ...overrides,
    };
}

export interface SaleLinkFixture {
    listingId: string;
    sellerId: string;
    buyerId: string;
    buyerName: string;
    amount: number;
    status: 'pending' | 'sold' | 'expired';
    createdAt: Date | string;
    expiresAt: Date | AdminTimestamp | string;
    usedAt?: Date | AdminTimestamp | string | null;
}

export function makeSaleLinkDoc(
    sellerId: string,
    buyerId: string,
    listingId: string,
    overrides: Partial<SaleLinkFixture> = {}
): SaleLinkFixture {
    const now = new Date();
    return {
        listingId,
        sellerId,
        buyerId,
        buyerName: 'Buyer Student',
        amount: 500,
        status: 'pending',
        // Sale links live 2h (the client creates them with a 2h expiry).
        createdAt: now,
        expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
        usedAt: null,
        ...overrides,
    };
}

export interface ConversationFixture {
    participantIds: string[];
    participants?: string[];
    participantNames: Record<string, string>;
    participantAvatars: Record<string, string>;
    lastMessage: string;
    lastMessageAt: Date | string;
    unreadCount: Record<string, number>;
    /** D2: the listing that anchors the conversation (required by the rules). */
    listingId?: string | null;
    /** D2: present only for seller-initiated chats (anchored to a bid). */
    bidId?: string;
}

export function makeConversationDoc(
    participantIds: string[],
    overrides: Partial<ConversationFixture> = {}
): ConversationFixture {
    const names: Record<string, string> = {};
    const avatars: Record<string, string> = {};
    const unread: Record<string, number> = {};
    for (const id of participantIds) {
        names[id] = `User ${id.slice(0, 6)}`;
        avatars[id] = '';
        unread[id] = 0;
    }
    return {
        participantIds,
        participants: participantIds,
        participantNames: names,
        participantAvatars: avatars,
        lastMessage: '',
        lastMessageAt: new Date(),
        unreadCount: unread,
        ...overrides,
    };
}

export interface MessageFixture {
    senderId: string;
    senderName: string;
    senderAvatar: string;
    text: string;
    read: boolean;
    createdAt: Date | string;
}

export function makeMessageDoc(
    senderId: string,
    text = 'Hi, is this still available?',
    overrides: Partial<MessageFixture> = {}
): MessageFixture {
    return {
        senderId,
        senderName: 'Campus Student',
        senderAvatar: '',
        text,
        read: false,
        createdAt: new Date(),
        ...overrides,
    };
}

export interface ConsentFixture {
    termsVersion: string;
    privacyVersion: string;
    acceptedAt: Date | string;
    method: 'password' | 'google' | 'existing-user';
    userAgent: string;
}

export function makeConsentDoc(overrides: Partial<ConsentFixture> = {}): ConsentFixture {
    return {
        termsVersion: '2026-04-12',
        privacyVersion: '2026-04-12',
        // D4: the rule requires acceptedAt == request.time.
        acceptedAt: serverTimestamp(),
        method: 'password',
        userAgent: 'Vitest-E2E/1.0',
        ...overrides,
    };
}
