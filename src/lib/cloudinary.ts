// ── Cloudinary listing photos (no-card image uploads) ────────────────────
// Listing photos are stored on Cloudinary's free plan (25 credits/month,
// no card), NOT on Firebase Storage (which needs Blaze + a card on this
// project). The cloud name and the UNSIGNED upload preset are public by
// design: an unsigned preset is meant to be embedded in client code, so
// these two values are safe to ship in NEXT_PUBLIC_ env vars. There is no
// API key or secret anywhere in the client.
//
// Flow: the seller's photo is compressed in the browser first
// (compressImageFile, max 1600px, quality 0.8) so uploads stay small and
// Cloudinary credits last, then uploaded straight to Cloudinary
// (uploadImageToCloudinary). The returned secure_url is stored in the
// listing's `images` array in Firestore. On display, optimizedCloudinaryUrl
// rewrites the URL with f_auto,q_auto so the browser gets the smallest
// format (AVIF/WebP) at the right quality.
//
// Fix 6 (DASHBOARD-ONLY, no code fix exists): the upload preset
// swap-society-listings is UNSIGNED, so anyone who reads the public
// cloud names and preset can upload to any hostel account, any folder,
// with no auth and no size/type check. No code change can fix that.
// Harden it in the Cloudinary dashboard on all four accounts
// (pkezloez, quebqzhz, xnlmuwx5, mvwqsaq7): allowed formats jpg/png/webp only,
// a max file size, the upload folder locked to swap-society/listings,
// and rate limits; monitor usage per account. Signed uploads would
// need a server (Blaze), which this Spark project does not have, so
// they are a future plan, not a code change here. Do NOT propose Blaze
// or touch Firebase Storage for this.

const UPLOAD_ENDPOINT = (cloudName: string): string =>
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

export const CLOUDINARY_MAX_DIM = 1600;
export const CLOUDINARY_QUALITY = 0.8;
const UPLOAD_TIMEOUT_MS = 30_000;

export interface CloudinaryAccount {
    cloudName: string;
    preset: string;
}

const CLOUD_NAME_ENV = 'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME';
const PRESET_ENV = 'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET';
const CLOUD_NAME_2_ENV = 'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2';
const PRESET_2_ENV = 'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_2';
const CLOUD_NAME_3_ENV = 'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_3';
const PRESET_3_ENV = 'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_3';
const CLOUD_NAME_4_ENV = 'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_4';
const PRESET_4_ENV = 'NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_4';

// One env-var pair per slot, in slot order. Slot 0 is the original env
// vars (pkezloez), slot 1 the `_2` vars (quebqzhz), slot 2 the `_3` vars
// (xnlmuwx5), slot 3 the `_4` vars (mvwqsaq7). This table is the single
// source of truth for slot order.
const CLOUDINARY_ACCOUNT_SLOTS: ReadonlyArray<readonly [string, string]> = [
    [CLOUD_NAME_ENV, PRESET_ENV],
    [CLOUD_NAME_2_ENV, PRESET_2_ENV],
    [CLOUD_NAME_3_ENV, PRESET_3_ENV],
    [CLOUD_NAME_4_ENV, PRESET_4_ENV],
];

/**
 * The account configured for one slot, or null when that slot has no
 * cloud name or no preset. Reads the slot's own env pair, so a missing
 * slot never shifts the accounts after it into its place.
 */
export function cloudinaryAccountAtSlot(slot: number): CloudinaryAccount | null {
    const pair = CLOUDINARY_ACCOUNT_SLOTS[slot];
    if (!pair) return null;
    const cloudName = process.env[pair[0]]?.trim() ?? '';
    const preset = process.env[pair[1]]?.trim() ?? '';
    if (!cloudName || !preset) return null;
    return { cloudName, preset };
}

/**
 * The Cloudinary accounts the app uploads to, in slot order. Only
 * accounts with both values set are used, so a single-account setup
 * keeps working unchanged.
 */
export function cloudinaryAccounts(): CloudinaryAccount[] {
    const accounts: CloudinaryAccount[] = [];
    for (let slot = 0; slot < CLOUDINARY_ACCOUNT_SLOTS.length; slot += 1) {
        const account = cloudinaryAccountAtSlot(slot);
        if (account) accounts.push(account);
    }
    return accounts;
}

// ── Per-hostel routing (test run) ────────────────────────────────────────
// Test run: four hostels, four Cloudinary accounts, one per hostel.
// Uploads route BY HOSTEL, not round-robin: a listing from a Vedavati user
// goes to pkezloez, Ganga to quebqzhz, Saraswati (NH) to xnlmuwx5,
// Bhramaputra (Ganga B) to mvwqsaq7.
// Hostel labels are Ayush's HOSTEL_SUGGESTIONS values, so 'Ganga' is
// 'Ganga A' here. Plain 'ganga' / 'saraswati' are accepted as aliases
// in case a profile was saved with the plain label; plain 'ganga b'
// routes to Ganga's account, like 'ganga a'.

/** The four hostels live in the test run (Ayush's HOSTEL_SUGGESTIONS labels). */
export const LIVE_TEST_HOSTELS = ['Vedavati', 'Ganga A', 'Saraswati (NH)', 'Bhramaputra (Ganga B)'] as const;

/** Message shown to a user whose hostel is not live in the test run. */
export const TEST_RUN_WAIT_MESSAGE = 'We are not available right now for you.';

/** Normalize a hostel label for matching (case/whitespace-insensitive). */
export function normalizeHostel(hostel: string): string {
    return hostel.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Normalized hostel label -> slot index into CLOUDINARY_ACCOUNT_SLOTS.
const HOSTEL_ACCOUNT_INDEX: Record<string, number> = {
    vedavati: 0,
    'ganga a': 1,
    ganga: 1,
    'ganga b': 1,
    'saraswati (nh)': 2,
    saraswati: 2,
    'bhramaputra (ganga b)': 3,
    bhramaputra: 3,
    'brahmaputra (ganga b)': 3,
    brahmaputra: 3,
};

/** True when the hostel is one of the four live test-run hostels. */
export function isLiveTestHostel(hostel: string): boolean {
    if (!hostel || !hostel.trim()) return false;
    return normalizeHostel(hostel) in HOSTEL_ACCOUNT_INDEX;
}

/**
 * The Cloudinary account a listing from this hostel uploads to, or null
 * when the hostel is not live in the test run, or when its account is not
 * configured. Returning null (instead of falling back to another account)
 * is deliberate: a Saraswati photo must never land on the Vedavati or
 * Ganga account. The caller falls back to compressed previews instead.
 */
export function cloudinaryAccountForHostel(hostel: string): CloudinaryAccount | null {
    const idx = HOSTEL_ACCOUNT_INDEX[normalizeHostel(hostel)];
    if (idx === undefined) return null;
    return cloudinaryAccountAtSlot(idx);
}

export function cloudinaryCloudName(): string {
    return cloudinaryAccounts()[0]?.cloudName ?? '';
}

export function cloudinaryUploadPreset(): string {
    return cloudinaryAccounts()[0]?.preset ?? '';
}

/** True when at least one account is configured; otherwise photo upload is
 *  off and the form falls back to compressed previews (photo optional). */
export function isCloudinaryConfigured(): boolean {
    return cloudinaryAccounts().length > 0;
}

let rotationIndex = 0;

/** Next account in round-robin order; consecutive uploads alternate so
 *  no single account carries every photo. Single-account setups always
 *  return that one account. */
export function pickCloudinaryAccount(): CloudinaryAccount | null {
    const accounts = cloudinaryAccounts();
    if (accounts.length === 0) return null;
    const account = accounts[rotationIndex % accounts.length] as CloudinaryAccount;
    rotationIndex += 1;
    return account;
}

/** Reset the round-robin counter (tests). */
export function resetCloudinaryRotation(): void {
    rotationIndex = 0;
}

/** Human-readable byte size, e.g. 380 KB / 2.4 MB. */
export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${trimNum(kb)} KB`;
    return `${trimNum(bytes / (1024 * 1024))} MB`;
}

function trimNum(n: number): string {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Target dimensions for a photo, capped at maxDim on the longest edge,
 *  aspect ratio preserved, never upscaled. Pure function, unit-tested. */
export function computeTargetSize(
    width: number,
    height: number,
    maxDim: number = CLOUDINARY_MAX_DIM
): { width: number; height: number } {
    if (width <= 0 || height <= 0) return { width: 0, height: 0 };
    if (width <= maxDim && height <= maxDim) return { width, height };
    if (width >= height) {
        return { width: maxDim, height: Math.max(1, Math.round((height * maxDim) / width)) };
    }
    return { width: Math.max(1, Math.round((width * maxDim) / height)), height: maxDim };
}

export interface CompressedImage {
    /** The file to upload (compressed), or the original when compression
     *  would not help or the browser cannot compress. */
    file: File;
    originalSize: number;
    compressedSize: number;
    /** Object URL of the file that will be uploaded: the true preview. */
    previewUrl: string;
    width: number;
    height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = src;
    });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
    return new Promise((resolve) => {
        if (typeof canvas.toBlob !== 'function') {
            resolve(null);
            return;
        }
        canvas.toBlob((blob) => {
            if (blob) {
                resolve(blob);
                return;
            }
            // WebP unsupported in this browser: fall back to JPEG.
            canvas.toBlob(resolve, 'image/jpeg', quality);
        }, 'image/webp', quality);
    });
}

/**
 * Compress a photo in the browser before upload: longest edge capped at
 * 1600px, WebP (or JPEG where WebP is unsupported) at quality 0.8.
 * Returns the original file untouched when compression would make it
 * bigger, when the image is already small, or when the browser cannot
 * compress (SSR / no canvas) — the upload still works, just uncompressed.
 */
export async function compressImageFile(
    file: File,
    opts: { maxDim?: number; quality?: number } = {}
): Promise<CompressedImage> {
    const maxDim = opts.maxDim ?? CLOUDINARY_MAX_DIM;
    const quality = opts.quality ?? CLOUDINARY_QUALITY;
    const originalSize = file.size;
    const asOriginal = (width = 0, height = 0): CompressedImage => ({
        file,
        originalSize,
        compressedSize: originalSize,
        previewUrl: URL.createObjectURL(file),
        width,
        height,
    });

    // No DOM (SSR, node, tests without stubs): cannot compress, keep original.
    if (
        typeof Image === 'undefined' ||
        typeof document === 'undefined' ||
        typeof URL === 'undefined' ||
        typeof URL.createObjectURL !== 'function'
    ) {
        return asOriginal();
    }

    const srcUrl = URL.createObjectURL(file);
    try {
        const img = await loadImage(srcUrl);
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;
        const { width, height } = computeTargetSize(naturalWidth, naturalHeight, maxDim);

        // Already within limits and already a compressed format: keep it.
        if (
            width === naturalWidth &&
            height === naturalHeight &&
            (file.type === 'image/jpeg' || file.type === 'image/webp')
        ) {
            return { ...asOriginal(width, height), previewUrl: srcUrl };
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return { ...asOriginal(width, height), previewUrl: srcUrl };
        ctx.drawImage(img, 0, 0, width, height);
        const blob = await canvasToBlob(canvas, quality);
        if (!blob) return { ...asOriginal(width, height), previewUrl: srcUrl };
        if (blob.size >= file.size) {
            return { ...asOriginal(width, height), previewUrl: srcUrl };
        }

        const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
        const compressedFile = new File([blob], `${baseName}.${ext}`, { type: blob.type });
        const previewUrl = URL.createObjectURL(compressedFile);
        URL.revokeObjectURL(srcUrl);
        return {
            file: compressedFile,
            originalSize,
            compressedSize: blob.size,
            previewUrl,
            width,
            height,
        };
    } catch {
        return asOriginal();
    }
}

export interface CloudinaryUploadResult {
    secureUrl: string;
    publicId: string;
}

// Folder every listing photo is stored under. Passed explicitly on
// every upload: the preset's own folder setting was not applied in the
// live smoke test (the asset landed at the root), so the folder is set
// here, where it is deterministic and visible in code.
export const CLOUDINARY_FOLDER = 'swap-society/listings';

/**
 * Upload a (compressed) photo to Cloudinary with the unsigned preset.
 * No API key or secret is used. When no account is given, the next account
 * in round-robin order is used, so consecutive uploads alternate between
 * the configured accounts. Throws on any failure; the caller falls back
 * to compressed previews so a failed upload never blocks a listing.
 */
export async function uploadImageToCloudinary(
    file: Blob,
    fileName: string,
    account?: CloudinaryAccount
): Promise<CloudinaryUploadResult> {
    const target = account ?? pickCloudinaryAccount();
    if (!target) {
        throw new Error('Cloudinary is not configured');
    }
    const { cloudName, preset } = target;

    const form = new FormData();
    form.append('file', file, fileName);
    form.append('upload_preset', preset);
    form.append('folder', CLOUDINARY_FOLDER);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
    try {
        const res = await fetch(UPLOAD_ENDPOINT(cloudName), {
            method: 'POST',
            body: form,
            signal: controller.signal,
        });
        const data: unknown = await res.json().catch(() => ({}));
        const body = (data ?? {}) as { secure_url?: unknown; public_id?: unknown; error?: { message?: unknown } };
        if (!res.ok) {
            const message = typeof body.error?.message === 'string' ? body.error.message : `HTTP ${res.status}`;
            throw new Error(`Cloudinary upload failed: ${message}`);
        }
        if (typeof body.secure_url !== 'string' || body.secure_url === '') {
            throw new Error('Cloudinary upload failed: no secure_url returned');
        }
        return {
            secureUrl: body.secure_url,
            publicId: typeof body.public_id === 'string' ? body.public_id : '',
        };
    } finally {
        clearTimeout(timeout);
    }
}

const CLOUDINARY_IMAGE_URL_RE =
    /^https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(.+)$/;

// The four Cloudinary accounts listing photos may come from.
export const LISTING_IMAGE_CLOUDS = ['pkezloez', 'quebqzhz', 'xnlmuwx5', 'mvwqsaq7'] as const;

const ALLOWED_LISTING_IMAGE_RE =
    /^https:\/\/res\.cloudinary\.com\/(pkezloez|quebqzhz|xnlmuwx5|mvwqsaq7)\/image\/upload\/.+$/;
const ALLOWED_DATA_IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,.+$/;

/** Fix 7: the same photo-URL allowlist the Firestore rules enforce — a
 *  Cloudinary URL from one of the four accounts, or a compressed
 *  data-URL fallback (jpeg/png/webp, at most 300000 chars). Anything
 *  else is dropped by createListing before it is written. */
export function isAllowedListingImageUrl(url: string): boolean {
    if (!url || typeof url !== 'string') return false;
    if (ALLOWED_LISTING_IMAGE_RE.test(url)) return true;
    return ALLOWED_DATA_IMAGE_RE.test(url) && url.length <= 300000;
}

/**
 * Rewrite a Cloudinary image URL for delivery: f_auto picks the smallest
 * format the browser supports (AVIF/WebP), q_auto picks the quality, and
 * w_ caps the width. URLs that already carry a transformation, and any
 * non-Cloudinary URL, are returned unchanged.
 */
export function optimizedCloudinaryUrl(url: string, width: number = 800): string {
    if (!url || typeof url !== 'string') return url;
    const match = CLOUDINARY_IMAGE_URL_RE.exec(url);
    if (!match) return url;
    const path = match[1];
    const firstSegment = path.split('/')[0] ?? '';
    // Already transformed (first segment is a transformation list): leave it.
    if (firstSegment.includes(',') || firstSegment.includes('=')) return url;
    const transforms = `f_auto,q_auto,w_${Math.max(1, Math.round(width))}`;
    return url.replace('/image/upload/', `/image/upload/${transforms}/`);
}
