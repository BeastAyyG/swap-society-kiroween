'use client';

import {
    collection,
    doc,
    setDoc,
    addDoc,
    getDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    Timestamp,
    increment,
    runTransaction,
} from 'firebase/firestore';
import {
    ref,
    uploadBytes,
    getDownloadURL,
} from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import type { Listing, Category, ListingCondition, ListingType, ListingStatus, ItemType } from '@/types';
import { DEFAULT_CATEGORY_IMAGES, stripUndefined } from '@/lib/utils';
import { isAllowedListingImageUrl } from '@/lib/cloudinary';

// Local storage key for persistent offline listings
const LOCAL_STORAGE_KEY = 'swapsociety_custom_listings';
const LOCAL_SUBSCRIBERS_KEY = 'swapsociety_subscribers';

function withTimeout<T>(promise: Promise<T>, ms = 6000): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore query timed out')), ms)
        ),
    ]);
}

const LEGACY_MOCK_ID_RE = /^([1-9]|10|sc-[1-9]|sc-10)$/;

function getLocalStoredListings(): Listing[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!stored) return [];
        const parsed: Listing[] = JSON.parse(stored);
        return parsed.filter((l) => !LEGACY_MOCK_ID_RE.test(l.id));
    } catch {
        return [];
    }
}

function saveLocalStoredListings(listings: Listing[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(listings));
    } catch (e) {
        console.warn('localStorage quota exceeded, trimming older listings:', e);
        // Keep newest listings that fit within quota
        for (let count = Math.max(1, listings.length - 1); count >= 1; count--) {
            try {
                localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(listings.slice(0, count)));
                return;
            } catch {
                // continue trimming
            }
        }
    }
}

export async function fileToCompressedDataUrl(file: File, maxDim = 700): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new window.Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    if (width > height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(reader.result as string);
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.72));
            };
            img.onerror = () => resolve(reader.result as string);
            img.src = reader.result as string;
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
    });
}

// ── Types ──────────────────────────────────────────────

export interface ListingFilters {
    category?: Category | 'all';
    itemType?: ItemType | 'all';
    condition?: ListingCondition | 'all';
    listingType?: ListingType | 'all';
    status?: ListingStatus | 'all';
    showSold?: boolean;
    sortBy?: 'newest' | 'price-asc' | 'price-desc' | 'popular';
    priceMin?: number;
    priceMax?: number;
    search?: string;
    limitCount?: number;
}

// ── Helpers ────────────────────────────────────────────

function firestoreTimestampToString(val: unknown): string {
    if (val instanceof Timestamp) return val.toDate().toISOString();
    if (typeof val === 'string') return val;
    return new Date().toISOString();
}

function docToListing(id: string, data: Record<string, unknown>): Listing {
    return {
        id,
        title: (data.title as string) ?? '',
        description: (data.description as string) ?? '',
        images: (data.images as string[]) ?? [],
        category: (data.category as Category) ?? 'other',
        itemType: (data.itemType as ItemType) ?? 'non-perishable',
        condition: (data.condition as ListingCondition) ?? 'good',
        listingType: (data.listingType as ListingType) ?? 'sale',
        price: (data.price as number) ?? 0,
        approxPrice: data.approxPrice as number | undefined,
        rentalDuration: data.rentalDuration as Listing['rentalDuration'],
        rentalStartDate: data.rentalStartDate as string | undefined,
        rentalEndDate: data.rentalEndDate as string | undefined,
        rentalNotes: data.rentalNotes as string | undefined,
        deposit: data.deposit as number | undefined,
        sellerId: (data.sellerId as string) ?? '',
        sellerName: (data.sellerName as string) ?? '',
        sellerAvatar: (data.sellerAvatar as string) ?? '',
        sellerPhone: (data.sellerPhone as string) ?? '',
        sellerUniversity: (data.sellerUniversity as string) ?? '',
        hostel: (data.hostel as string) || undefined,
        sellerRating: (data.sellerRating as number) ?? 0,
        status: (data.status as ListingStatus) ?? 'active',
        views: (data.views as number) ?? 0,
        likes: (data.likes as number) ?? 0,
        createdAt: firestoreTimestampToString(data.createdAt),
        updatedAt: firestoreTimestampToString(data.updatedAt),
        isAuction: data.isAuction as boolean | undefined,
        // Spark-only: auction times are stored as Firestore Timestamps so
        // the bid rules can compare them against request.time. The read
        // converts back to an ISO string for the UI (and tolerates a plain
        // string, for listings written before this change).
        auctionStartTime: data.auctionStartTime == null ? undefined : firestoreTimestampToString(data.auctionStartTime),
        auctionEndTime: data.auctionEndTime == null ? undefined : firestoreTimestampToString(data.auctionEndTime),
        startingBid: data.startingBid as number | undefined,
        currentBid: data.currentBid as number | undefined,
        currentBidderId: data.currentBidderId as string | undefined,
        currentBidderName: data.currentBidderName as string | undefined,
        bidCount: data.bidCount as number | undefined,
        soldToId: data.soldToId as string | undefined,
        soldToName: data.soldToName as string | undefined,
        soldPrice: data.soldPrice as number | undefined,
        saleOfferId: data.saleOfferId as string | undefined,
        saleBidId: data.saleBidId as string | undefined,
        saleLinkId: data.saleLinkId as string | undefined,
        consumedSaleIds: data.consumedSaleIds as string[] | undefined,
        quantity: data.quantity as number | undefined,
        available: data.available as number | undefined,
        buyers: data.buyers as string[] | undefined,
    };
}

// ── Create ─────────────────────────────────────────────

export async function createListing(
    data: Omit<Listing, 'id' | 'images' | 'createdAt' | 'updatedAt' | 'views' | 'likes'>,
    imageFiles: File[] = [],
    imagePreviewUrls: string[] = [],
    // Cloudinary: secure_urls already uploaded by the form (compressed
    // first). When present these win outright — no Firebase Storage attempt
    // and no data-URL fallback. When absent/empty the old fallback runs
    // (Storage, then compressed data URLs), so the form works with photos
    // even when Cloudinary is not configured.
    uploadedImageUrls: string[] = [],
): Promise<string> {
    const newId = `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    // Fix 14: the starting bid is capped at 100000000 by the rules.
    const listingStartingBid = (data as { startingBid?: unknown }).startingBid;
    if (typeof listingStartingBid === 'number' && listingStartingBid > 100000000) {
        throw new Error('Starting bid must be at most 100000000');
    }
    // Validation: price and original price must be below 1 lakh (100,000)
    const listingPrice = (data as { price?: unknown }).price;
    if (typeof listingPrice === 'number' && (listingPrice < 0 || listingPrice >= 100000)) {
        throw new Error('Price must be below ₹1,00,000 (1 lakh).');
    }
    const listingApproxPrice = (data as { approxPrice?: unknown }).approxPrice;
    if (
        listingApproxPrice !== undefined &&
        (typeof listingApproxPrice !== 'number' || listingApproxPrice < 0 || listingApproxPrice >= 100000)
    ) {
        throw new Error('Original price must be below ₹1,00,000 (1 lakh).');
    }
    // Validation: quantity must be below 100 (1 - 99)
    const rawQuantity = (data as { quantity?: unknown }).quantity;
    if (
        rawQuantity !== undefined &&
        (typeof rawQuantity !== 'number' || rawQuantity < 1 || rawQuantity >= 100)
    ) {
        throw new Error('Quantity must be between 1 and 99 (below 100).');
    }
    // Black market items can only be sold, not rented
    if (data.itemType === 'perishable' && data.listingType !== 'sale') {
        throw new Error('Black market items can only be sold, not rented.');
    }
    if (data.sellerId) {
        const dailyCount = await getUserDailyListingCount(data.sellerId, data.itemType);
        if (dailyCount >= MAX_DAILY_LISTINGS_PER_USER) {
            const sectionLabel = data.itemType === 'perishable' ? 'Black Market' : 'Essential';
            throw new Error(
                `Daily limit reached: Maximum ${MAX_DAILY_LISTINGS_PER_USER} listings per day allowed for ${sectionLabel} items.`
            );
        }
    }
    // Fix 9: a listing phone must be a valid Indian mobile (the rules
    // also require it to equal the seller's profile phone).
    const listingPhone = (data as { sellerPhone?: unknown }).sellerPhone;
    if (listingPhone != null && listingPhone !== '') {
        if (typeof listingPhone !== 'string' || !/^[6-9][0-9]{9}$/.test(listingPhone)) {
            throw new Error('Enter a valid 10-digit Indian mobile number.');
        }
    }

    let resolvedImages: string[] = [];

    if (uploadedImageUrls.length > 0) {
        // Fix 7 + 19: only allowed photo URLs are kept, at most 1.
        resolvedImages = uploadedImageUrls
            .filter((u) => typeof u === 'string' && isAllowedListingImageUrl(u.trim()))
            .slice(0, 1);
    }

    // Fix 18 (recorded residual): a true per-listing photo count in
    // Storage needs a server, which this Spark project does not have.
    // The Firestore 1-photo cap still holds, so extra Storage objects
    // can never be referenced by a listing. No Storage change is made.
    // Fix 19: the 1-photo cap applies to every image path, not just
    // the Cloudinary one. Only the first file is ever uploaded or
    // converted, so a direct createListing call cannot stage 5 photos.
    const cappedImageFiles = imageFiles.slice(0, 1);
    const cappedPreviewUrls = imagePreviewUrls.slice(0, 1);
    if (resolvedImages.length === 0 && cappedImageFiles.length > 0) {
        if (storage) {
            try {
                const uploadPromises = cappedImageFiles.map(async (file, idx) => {
                    const storageRef = ref(storage!, `listings/${newId}/${idx}_${file.name}`);
                    await withTimeout(uploadBytes(storageRef, file), 10000);
                    return await getDownloadURL(storageRef);
                });
                resolvedImages = await Promise.all(uploadPromises);
            } catch (err) {
                console.warn('Firebase Storage upload failed, falling back to compressed data URL:', err);
            }
        }

        if (resolvedImages.length === 0) {
            const existingDataUrls = cappedPreviewUrls.filter((u) => u.startsWith('data:image/'));
            if (existingDataUrls.length === cappedImageFiles.length) {
                resolvedImages = existingDataUrls;
            } else {
                try {
                    resolvedImages = await Promise.all(
                        cappedImageFiles.map((file) => fileToCompressedDataUrl(file))
                    );
                } catch {
                    resolvedImages = cappedPreviewUrls.filter((u) => !u.startsWith('blob:'));
                }
            }
        }
    } else if (resolvedImages.length === 0 && cappedPreviewUrls.length > 0) {
        resolvedImages = cappedPreviewUrls.filter((u) => !u.startsWith('blob:'));
    }

    // Fix 7: anything that is not an allowed photo URL is dropped, and
    // at most 1 photo is kept. When no photo survives, images stays empty
    // and the UI falls back to the category image at read time
    // (getListingImage), so no Unsplash URL is ever stored in Firestore.
    resolvedImages = resolvedImages
        .filter((u) => typeof u === 'string' && isAllowedListingImageUrl(u.trim()))
        .slice(0, 1);

    const cleanData = stripUndefined(data as Record<string, unknown>);
    // INVENTORY: a listing carries a unit count so the same item is not
    // re-listed N times. `available` starts equal to `quantity` (the rule
    // enforces this) and is decremented by the sale transaction on each
    // completed sale.
    const quantity =
        typeof (data as { quantity?: number }).quantity === 'number' &&
        (data as { quantity?: number }).quantity! >= 1 &&
        (data as { quantity?: number }).quantity! < 100
            ? Math.trunc((data as { quantity?: number }).quantity!)
            : 1;

    // Spark-only: auction times are stored as Firestore Timestamps (the bid
    // rules compare them against request.time). Convert the ISO strings the
    // form supplies; leave them out when this is not an auction.
    const auctionTimes: { auctionStartTime?: Timestamp; auctionEndTime?: Timestamp } = {};
    if (data.isAuction && typeof data.auctionStartTime === 'string' && data.auctionStartTime) {
        auctionTimes.auctionStartTime = Timestamp.fromDate(new Date(data.auctionStartTime));
    }
    if (data.isAuction && typeof data.auctionEndTime === 'string' && data.auctionEndTime) {
        auctionTimes.auctionEndTime = Timestamp.fromDate(new Date(data.auctionEndTime));
    }

    const newListing: Listing = {
        ...data,
        quantity,
        available: quantity,
        buyers: [],
        saleOfferId: '',
        saleBidId: '',
        saleLinkId: '',
        consumedSaleIds: [],
        id: newId,
        images: resolvedImages,
        views: 1,
        likes: 0,
        createdAt: now,
        updatedAt: now,
    };

    // Fix 19: validate the image count before any local save, and save
    // locally only after the Firestore write succeeds (or when there is
    // no Firestore connection at all). The old order saved first, so a
    // direct createListing call with 5 images left a 5-photo listing
    // visible in the caller's own browser even after Firestore rejected it.
    if (newListing.images.length === 0) {
        throw new Error('A photo of the item is required to publish a listing.');
    }
    if (newListing.images.length > 1) {
        throw new Error('A listing can have at most 1 photo.');
    }

    // Persist to Firestore with matching document ID (strip undefined values)
    if (db) {
        try {
            await withTimeout(
                setDoc(doc(db, 'listings', newId), {
                    ...cleanData,
                    ...auctionTimes,
                    quantity,
                    available: quantity,
                    buyers: [],
                    saleOfferId: '',
                    saleBidId: '',
                    saleLinkId: '',
                    consumedSaleIds: [],
                    id: newId,
                    images: resolvedImages,
                    views: 1,
                    likes: 0,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                })
            );
        } catch (err) {
            throw new Error(`Failed to create listing: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }

    // Save in localStorage so user listings instantly appear, only after
    // the Firestore write above succeeded (or when db is absent).
    const local = getLocalStoredListings();
    saveLocalStoredListings([newListing, ...local]);

    return newId;
}

// ── Toggle Status (Paused / Available) ─────────────────
// D5: a client may no longer set `sold` — sales are recorded by the
// accept-offer / sell-to-bidder transaction (src/lib/offers.ts,
// src/lib/bids.ts), which also decrements `available`. What a seller
// can still do from the client is pause and resume their own listing.

export async function toggleListingStatus(id: string, currentStatus: ListingStatus): Promise<ListingStatus> {
    const nextStatus: ListingStatus = currentStatus === 'paused' ? 'active' : 'paused';

    // Update in local storage
    const local = getLocalStoredListings();
    const existingIndex = local.findIndex((l) => l.id === id);
    if (existingIndex >= 0) {
        local[existingIndex].status = nextStatus;
        local[existingIndex].updatedAt = new Date().toISOString();
        saveLocalStoredListings(local);
    }

    // Update in Firebase if active
    if (db) {
        try {
            await withTimeout(
                updateDoc(doc(db, 'listings', id), {
                    status: nextStatus,
                    updatedAt: serverTimestamp(),
                })
            );
        } catch (err) {
            throw new Error(`Failed to update listing status: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }

    return nextStatus;
}

// ── Manual Stock Decrement ─────────────────
// The seller sold a unit outside the site (e.g. in a WhatsApp
// marketplace group) and reduces the on-site stock by one. A
// Firestore transaction re-reads the listing, so two taps cannot
// oversell: available drops by exactly one, and the listing
// closes ('sold') only when the last unit goes. Only `available`,
// `status` and `updatedAt` change (see manualStockDecrement in
// firestore.rules).

export async function decrementStock(id: string): Promise<{ available: number; status: ListingStatus }> {
    // Local-only listing (no Firestore): mirror the same decrement.
    if (!db) {
        const local = getLocalStoredListings();
        const idx = local.findIndex((l) => l.id === id);
        if (idx < 0) throw new Error('This listing no longer exists.');
        const cur = typeof local[idx].available === 'number' ? local[idx].available : (local[idx].quantity ?? 1);
        if (cur < 1) throw new Error('This listing is sold out.');
        const next = cur - 1;
        local[idx].available = next;
        local[idx].status = next === 0 ? 'sold' : 'active';
        local[idx].updatedAt = new Date().toISOString();
        saveLocalStoredListings(local);
        return { available: next, status: local[idx].status };
    }

    const listingRef = doc(db, 'listings', id);
    let result: { available: number; status: ListingStatus };
    try {
        result = await withTimeout(
            runTransaction(db, async (transaction) => {
                const snap = await transaction.get(listingRef);
                if (!snap.exists()) throw new Error('This listing no longer exists.');
                const data = snap.data();
                const available = typeof data.available === 'number' ? data.available : 1;
                if (available < 1) throw new Error('This listing is sold out.');
                const newAvailable = available - 1;
                const newStatus: ListingStatus = newAvailable === 0 ? 'sold' : 'active';
                transaction.update(listingRef, {
                    available: newAvailable,
                    status: newStatus,
                    updatedAt: serverTimestamp(),
                });
                return { available: newAvailable, status: newStatus };
            }),
            15000
        );
    } catch (err) {
        throw new Error(`Failed to reduce stock: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }

    // Mirror to local storage if this listing is also stored locally.
    const local = getLocalStoredListings();
    const idx = local.findIndex((l) => l.id === id);
    if (idx >= 0) {
        local[idx].available = result.available;
        local[idx].status = result.status;
        local[idx].updatedAt = new Date().toISOString();
        saveLocalStoredListings(local);
    }
    return result;
}

// ── Read Single ────────────────────────────────────────

export async function getListing(id: string): Promise<Listing | null> {
    if (db) {
        try {
            const snap = await withTimeout(getDoc(doc(db, 'listings', id)));
            if (snap.exists()) {
                const listing = docToListing(snap.id, snap.data() as Record<string, unknown>);
                if (listing.status !== 'deleted') return listing;
                return null;
            }
        } catch {
            // fallback to local
        }
    }

    const local = getLocalStoredListings();
    const foundLocal = local.find((l) => l.id === id && l.status !== 'deleted');
    return foundLocal || null;
}

// ── Read Multiple with Filters ─────────────────────────

export async function getListings(filters: ListingFilters = {}): Promise<Listing[]> {
    const combinedMap = new Map<string, Listing>();

    // 1. Load from Firestore if configured
    if (db) {
        try {
            const q = query(
                collection(db, 'listings'),
                orderBy('createdAt', 'desc'),
                limit(100)
            );
            const snap = await withTimeout(getDocs(q));
            snap.docs.forEach((d) => {
                const listing = docToListing(d.id, d.data() as Record<string, unknown>);
                if (listing.status !== 'deleted') {
                    combinedMap.set(listing.id, listing);
                }
            });
        } catch (err) {
            console.warn('Firestore getListings failed, using local listings:', err);
        }
    }

    // 2. Merge local listings (local overrides if newer or offline-created)
    const localItems = getLocalStoredListings();
    localItems.forEach((item) => {
        if (item.status !== 'deleted' && !combinedMap.has(item.id)) {
            combinedMap.set(item.id, item);
        }
    });

    let results = Array.from(combinedMap.values());

    // 1. Perishable vs Non-Perishable Filter
    if (filters.itemType && filters.itemType !== 'all') {
        results = results.filter((l) => l.itemType === filters.itemType);
    }

    // 2. Category Filter
    if (filters.category && filters.category !== 'all') {
        results = results.filter((l) => l.category === filters.category);
    }

    // 3. Sell vs Rent Filter
    if (filters.listingType && filters.listingType !== 'all') {
        results = results.filter((l) => l.listingType === filters.listingType || l.listingType === 'both');
    }

    // 4. Sold / Available Filter
    if (filters.status && filters.status !== 'all') {
        results = results.filter((l) => l.status === filters.status);
    } else if (filters.showSold === false) {
        results = results.filter((l) => l.status === 'active');
    }

    // 5. Condition Filter
    if (filters.condition && filters.condition !== 'all') {
        results = results.filter((l) => l.condition === filters.condition);
    }

    // 6. Text Search
    if (filters.search) {
        const q = filters.search.toLowerCase().trim();
        results = results.filter(
            (l) =>
                l.title.toLowerCase().includes(q) ||
                l.description.toLowerCase().includes(q) ||
                (l.hostel?.toLowerCase().includes(q) ?? false) ||
                l.sellerUniversity.toLowerCase().includes(q) ||
                l.category.toLowerCase().includes(q)
        );
    }

    // 7. Price Filter
    if (filters.priceMin !== undefined && filters.priceMin > 0) {
        results = results.filter((l) => l.price >= filters.priceMin!);
    }
    if (filters.priceMax !== undefined && filters.priceMax > 0) {
        results = results.filter((l) => l.price <= filters.priceMax!);
    }

    // 8. Sorting
    switch (filters.sortBy) {
        case 'price-asc':
            results.sort((a, b) => a.price - b.price);
            break;
        case 'price-desc':
            results.sort((a, b) => b.price - a.price);
            break;
        case 'popular':
            results.sort((a, b) => b.likes - a.likes);
            break;
        default:
            results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    if (filters.limitCount) {
        results = results.slice(0, filters.limitCount);
    }

    return results;
}

// ── Read User's Listings ───────────────────────────────

export const MAX_DAILY_LISTINGS_PER_USER = 5;

export async function getUserDailyListingCount(
    userId: string,
    itemType?: ItemType
): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfDayMs = startOfDay.getTime();

    const listings = await getUserListings(userId);
    const todayListings = listings.filter((l) => {
        if (l.status === 'deleted') return false;
        if (itemType && l.itemType !== itemType) return false;
        const createdMs = new Date(l.createdAt).getTime();
        return !Number.isNaN(createdMs) && createdMs >= startOfDayMs;
    });

    return todayListings.length;
}

export async function getUserListings(userId: string): Promise<Listing[]> {
    const all = await getListings({ showSold: true });
    return all.filter((l) => l.sellerId === userId);
}

// ── Update Listing ─────────────────────────────────────

export async function updateListing(
    id: string,
    data: Partial<Omit<Listing, 'id' | 'createdAt'>>,
): Promise<void> {
    const local = getLocalStoredListings();
    const updated = local.map((l) => (l.id === id ? { ...l, ...data, updatedAt: new Date().toISOString() } : l));
    saveLocalStoredListings(updated);

    if (db) {
        try {
            const cleanData = stripUndefined(data as Record<string, unknown>);
            await withTimeout(
                updateDoc(doc(db, 'listings', id), {
                    ...cleanData,
                    updatedAt: serverTimestamp(),
                })
            );
        } catch (err) {
            throw new Error(`Failed to update listing: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }
}

// ── Delete Listing ─────────────────────────────────────

export async function deleteListing(id: string): Promise<void> {
    const local = getLocalStoredListings();
    const updated = local.filter((l) => l.id !== id);
    saveLocalStoredListings(updated);

    if (db) {
        try {
            await withTimeout(
                updateDoc(doc(db, 'listings', id), {
                    status: 'deleted',
                    updatedAt: serverTimestamp(),
                })
            );
        } catch (err) {
            throw new Error(`Failed to delete listing: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }
}

// ── Increment Views ───────────────────────────────────
// Fix 11: views are frozen in the Firestore rules, so this write is
// denied for every caller (it was already denied for visitors). Kept
// exported for compatibility; the listing page no longer calls it.
export async function incrementViews(id: string): Promise<void> {
    const local = getLocalStoredListings();
    const updated = local.map((l) => (l.id === id ? { ...l, views: (l.views || 0) + 1 } : l));
    saveLocalStoredListings(updated);

    if (db) {
        try {
            await withTimeout(
                updateDoc(doc(db, 'listings', id), {
                    views: increment(1),
                })
            );
        } catch (err) {
            console.warn('Firebase incrementViews error:', err);
        }
    }
}

// ── Subscribe to Campus Drop Alerts ───────────────────

export async function subscribeToDrops(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;

    if (typeof window !== 'undefined') {
        try {
            const stored = localStorage.getItem(LOCAL_SUBSCRIBERS_KEY);
            const list: string[] = stored ? JSON.parse(stored) : [];
            if (!list.includes(cleanEmail)) {
                localStorage.setItem(LOCAL_SUBSCRIBERS_KEY, JSON.stringify([...list, cleanEmail]));
            }
        } catch {
            // ignore
        }
    }

    if (db) {
        try {
            await withTimeout(
                addDoc(collection(db, 'subscribers'), {
                    email: cleanEmail,
                    createdAt: serverTimestamp(),
                })
            );
        } catch (err) {
            throw new Error(`Failed to subscribe: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    }
}

export async function unsubscribeFromDrops(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;

    if (typeof window !== 'undefined') {
        try {
            const stored = localStorage.getItem(LOCAL_SUBSCRIBERS_KEY);
            const list: string[] = stored ? JSON.parse(stored) : [];
            localStorage.setItem(
                LOCAL_SUBSCRIBERS_KEY,
                JSON.stringify(list.filter((e) => e !== cleanEmail))
            );
        } catch {
            // ignore
        }
    }

    if (db) {
        try {
            const q = query(collection(db, 'subscribers'), where('email', '==', cleanEmail));
            const snap = await withTimeout(getDocs(q));
            await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
        } catch (err) {
            console.warn('Firebase unsubscribe error:', err);
        }
    }
}
