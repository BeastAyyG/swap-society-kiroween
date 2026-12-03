import { Category, CategoryInfo, Listing } from '@/types';
import { optimizedCloudinaryUrl } from './cloudinary';

export function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(price);
}

export function formatDate(dateString: string): string {
    try {
        const date = new Date(dateString);
        return new Intl.DateTimeFormat('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        }).format(date);
    } catch {
        return dateString;
    }
}

export function timeAgo(dateString: string): string {
    try {
        const date = new Date(dateString);
        const now = new Date();
        const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        const intervals: [number, string][] = [
            [31536000, 'year'],
            [2592000, 'month'],
            [86400, 'day'],
            [3600, 'hour'],
            [60, 'minute'],
            [1, 'second'],
        ];

        for (const [value, unit] of intervals) {
            const count = Math.floor(seconds / value);
            if (count >= 1) {
                return `${count} ${unit}${count !== 1 ? 's' : ''} ago`;
            }
        }
        return 'just now';
    } catch {
        return 'recently';
    }
}

export function truncate(str: string, maxLen: number): string {
    if (str.length <= maxLen) return str;
    return str.slice(0, maxLen).trim() + '…';
}

export function normalizeIndianPhone(phone: string): string {
    let digits = phone.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
        digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith('0')) {
        digits = digits.slice(1);
    }
    return digits;
}

export function isValidIndianPhone(phone: string): boolean {
    return /^[6-9]\d{9}$/.test(normalizeIndianPhone(phone));
}

export function createWhatsAppLink(phone: string, title: string, price: number, listingType: string): string {
    const cleanPhone = normalizeIndianPhone(phone);
    const standardPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const typeLabel = listingType === 'rent' ? 'renting' : 'buying';
    const text = encodeURIComponent(
        `Hi! I saw your listing for "${title}" (${formatPrice(price)}) on SwapSociety and I'm interested in ${typeLabel} it. Is it still available on campus?`
    );
    return `https://wa.me/${standardPhone}?text=${text}`;
}

export function openWhatsAppUrl(url: string): void {
    if (typeof window === 'undefined' || !url) return;
    const isMobile =
        typeof navigator !== 'undefined' &&
        /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
    if (isMobile) {
        window.location.assign(url);
        return;
    }
    const win = window.open(url, '_blank');
    if (win) {
        win.opener = null;
    } else {
        window.location.assign(url);
    }
}

export const CATEGORIES: CategoryInfo[] = [
    { id: 'food', label: 'Food & Snacks', icon: '', color: '#03AA82' },
    { id: 'electronics', label: 'Electronics', icon: '', color: '#6B5CE7' },
    { id: 'clothing', label: 'Clothing', icon: '', color: '#9787F3' },
    { id: 'books', label: 'Books & Notes', icon: '', color: '#3B82F6' },
    { id: 'shoes', label: 'Footwear', icon: '', color: '#00D4AA' },
    { id: 'watches', label: 'Watches', icon: '', color: '#FFB830' },
    { id: 'accessories', label: 'Accessories', icon: '', color: '#FF6B6B' },
    { id: 'furniture', label: 'Furniture', icon: '', color: '#4ECDC4' },
    { id: 'sports', label: 'Sports', icon: '', color: '#45B7D1' },
    { id: 'music', label: 'Audio & Music', icon: '', color: '#FF8A65' },
    { id: 'other', label: 'Other', icon: '', color: '#9CA3AF' },
];

export function getCategoryInfo(category: Category): CategoryInfo {
    return CATEGORIES.find(c => c.id === category) || CATEGORIES[CATEGORIES.length - 1];
}

export const DEFAULT_CATEGORY_IMAGES: Record<string, string> = {
    food: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&auto=format&fit=crop&q=80',
    electronics: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=600&auto=format&fit=crop&q=80',
    clothing: 'https://images.unsplash.com/photo-1523381294911-8d3cead13475?w=600&auto=format&fit=crop&q=80',
    books: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
    shoes: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80',
    watches: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?w=600&auto=format&fit=crop&q=80',
    accessories: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&auto=format&fit=crop&q=80',
    furniture: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=600&auto=format&fit=crop&q=80',
    sports: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=600&auto=format&fit=crop&q=80',
    music: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=600&auto=format&fit=crop&q=80',
    other: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=600&auto=format&fit=crop&q=80',
};

export function getListingImage(images?: string[], category?: string, width: number = 800): string {
    const validImage = images?.find(
        (img) =>
            img &&
            typeof img === 'string' &&
            !img.includes('placeholder.jpg') &&
            !img.startsWith('blob:') &&
            img.trim().length > 0
    );
    if (validImage) {
        // Cloudinary-hosted photos are served with f_auto,q_auto so the
        // browser gets the smallest format at the right quality; every
        // other URL (Unsplash defaults, data URLs) passes through unchanged.
        return optimizedCloudinaryUrl(validImage, width);
    }
    if (category && DEFAULT_CATEGORY_IMAGES[category]) {
        return DEFAULT_CATEGORY_IMAGES[category];
    }
    return DEFAULT_CATEGORY_IMAGES.other;
}

/** Remove keys with `undefined` values before writing to Firestore. */
export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(obj).filter(([, v]) => v !== undefined)
    );
}

export const HOSTEL_SUGGESTIONS = [
    'Ganga A',
    'Bhramaputra (Ganga B)',
    'Saraswati (NH)',
    'Vedavati',
    'Tista',
    'Yamuna',
    'Krishna',
    'Kavari',
    'Godavari',
] as const;

const GENERIC_LOCATIONS = new Set(['campus member', '—', '-']);

/** Resolve the hostel label shown on a listing's product photo and details. */
export function getListingHostel(listing: { hostel?: string; sellerUniversity?: string }): string {
    const explicit = listing.hostel?.trim();
    if (explicit) return explicit;
    const fallback = listing.sellerUniversity?.trim();
    if (!fallback || GENERIC_LOCATIONS.has(fallback.toLowerCase())) return '';
    return fallback;
}

/** Check if a listing belongs to a specific hostel. */
export function isListingInHostel(
    listing: { hostel?: string; sellerUniversity?: string },
    targetHostel: string
): boolean {
    if (!targetHostel) return false;
    const lHostel = getListingHostel(listing).trim().toLowerCase();
    const tHostel = targetHostel.trim().toLowerCase();
    if (!lHostel) return false;
    return lHostel === tHostel || lHostel.includes(tHostel) || tHostel.includes(lHostel);
}

/** Feature toggle for bidding/offer-deal UI (disabled until built later). */
export const BIDDING_ENABLED = false;

// No mock/AI-generated sample data; all listings come from Firestore / user submissions.
export function generateMockListings(): Listing[] {
    return [];
}
