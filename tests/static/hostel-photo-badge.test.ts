import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { getListingHostel, isListingInHostel, HOSTEL_SUGGESTIONS, BIDDING_ENABLED } from '@/lib/utils';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
    return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

describe('Hostel entry, 1-photo restriction, bidding disabled flag, and marketplace filter contracts', () => {
    it('contains all 9 specific campus hostels and resolves hostel filtering accurately', () => {
        expect(HOSTEL_SUGGESTIONS).toEqual([
            'Ganga A',
            'Bhramaputra (Ganga B)',
            'Saraswati (NH)',
            'Vedavati',
            'Tista',
            'Yamuna',
            'Krishna',
            'Kavari',
            'Godavari',
        ]);

        expect(getListingHostel({ hostel: '  Vedavati ', sellerUniversity: 'Campus Member' })).toBe('Vedavati');
        expect(getListingHostel({ sellerUniversity: 'Krishna' })).toBe('Krishna');
        expect(getListingHostel({ sellerUniversity: 'Campus Member' })).toBe('');
        expect(getListingHostel({ sellerUniversity: 'Campus Member' })).toBe('');
        expect(getListingHostel({ sellerUniversity: '—' })).toBe('');
        expect(getListingHostel({})).toBe('');

        expect(isListingInHostel({ hostel: 'Ganga A' }, 'Ganga A')).toBe(true);
        expect(isListingInHostel({ hostel: 'Ganga A' }, 'Krishna')).toBe(false);
        expect(isListingInHostel({ sellerUniversity: 'Bhramaputra (Ganga B)' }, 'Bhramaputra (Ganga B)')).toBe(true);
    });

    it('SellingForm restricts uploads to only 1 product photo and requires hostel', () => {
        const src = readSrc('src/components/marketplace/SellingForm.tsx');
        expect(src).toContain('const MAX_PHOTOS = 1;');
        expect(src).toContain('id="listing-hostel"');
        expect(src).not.toContain('<select id="listing-hostel"');
        expect(src).not.toContain('Select your hostel');
        expect(src).toContain('HostelPhotoBadge');
        expect(src).toContain('hostel: trimmedHostel');
        expect(src).toContain('sellerUniversity: trimmedHostel');
        expect(src).toContain('1 photo only');

        const rules = readSrc('firestore.rules');
        // Fix 7: validImages caps the array at 1 and only allows a
        // Cloudinary URL or a capped data URL as its single entry.
        expect(rules).toContain('function validImages(images)');
        expect(rules).toContain('images.size() <= 1');
        expect(rules).toContain('isAllowedImageUrl(images[0])');
    });

    it('bidding UI is disabled via BIDDING_ENABLED flag across cards, listing form, and detail page', () => {
        expect(BIDDING_ENABLED).toBe(false);
        for (const rel of [
            'src/components/listing/ListingCard.tsx',
            'src/components/marketplace/SellingForm.tsx',
            'src/app/listing/[id]/page.tsx',
        ]) {
            expect(readSrc(rel)).toContain('BIDDING_ENABLED');
        }
    });

    it('product photo surfaces render HostelPhotoBadge via getListingHostel', () => {
        for (const rel of [
            'src/components/listing/ListingCard.tsx',
            'src/app/listing/[id]/page.tsx',
            'src/app/my-listings/page.tsx',
        ]) {
            const src = readSrc(rel);
            expect(src).toContain('HostelPhotoBadge');
            expect(src).toContain('getListingHostel(listing)');
        }
    });

    it('MandatoryProfileGate is wired into layout and enforces hostel and room number', () => {
        const layoutSrc = readSrc('src/app/layout.tsx');
        expect(layoutSrc).toContain('MandatoryProfileGate');

        const gateSrc = readSrc('src/components/providers/MandatoryProfileGate.tsx');
        expect(gateSrc).toContain('profile?.hostel');
        expect(gateSrc).toContain('profile?.roomNumber');
        expect(gateSrc).toContain("router.replace('/profile?mandatory=1')");
    });

    it('marketplace strictly locks to userHostel and contains no dropdown or clear button to switch hostels', () => {
        const exploreSrc = readSrc('src/app/explore/page.tsx');
        expect(exploreSrc).toContain('userHostel');
        expect(exploreSrc).not.toContain('<select');
        expect(exploreSrc).not.toContain('hostelClearBtn');

        const essentialsSrc = readSrc('src/components/marketplace/CampusEssentialsSection.tsx');
        expect(essentialsSrc).toContain('userHostel');
        expect(essentialsSrc).not.toContain('<select');
        expect(essentialsSrc).not.toContain('hostelClearBtn');
    });

    it('profile allows changing to every campus hostel in HOSTEL_SUGGESTIONS and firestore.rules validHostel matches', () => {
        const rules = readSrc('firestore.rules');
        const campusBlockMatch = rules.match(/function isCampusHostel\(hostel\)\s*\{[\s\S]*?\}/);
        expect(campusBlockMatch).not.toBeNull();
        const campusBlock = campusBlockMatch![0];
        for (const hostel of HOSTEL_SUGGESTIONS) {
            expect(campusBlock).toContain(`'${hostel}'`);
        }

        const validHostelMatch = rules.match(/function validHostel\(\)\s*\{[\s\S]*?\}/);
        expect(validHostelMatch).not.toBeNull();
        expect(validHostelMatch![0]).toContain('isCampusHostel(h)');
        expect(validHostelMatch![0]).not.toContain('isLiveHostel(h)');

        const profileSrc = readSrc('src/app/profile/page.tsx');
        expect(profileSrc).toContain('HOSTEL_SUGGESTIONS.map');
        expect(profileSrc).toContain('id="prof-hostel"');
        expect(profileSrc).toContain('openEditor');
    });

    it('ListingCard hides WhatsApp number on cards and listing detail restricts buy/chat/WhatsApp to same hostel', () => {
        const cardSrc = readSrc('src/components/listing/ListingCard.tsx');
        expect(cardSrc).not.toContain('createWhatsAppLink');
        expect(cardSrc).not.toContain('openWhatsAppUrl');
        expect(cardSrc).not.toContain('sellerPhone');
        expect(cardSrc).not.toContain('whatsAppBtn');

        const detailSrc = readSrc('src/app/listing/[id]/page.tsx');
        expect(detailSrc).toContain('const isSameHostel');
        expect(detailSrc).toContain('canBuyOrChat && listing.sellerPhone');
        expect(detailSrc).toContain(') : !isSameHostel ? (');

        const rules = readSrc('firestore.rules');
        const convBlock = rules.match(/match \/conversations\/\{conversationId\}[\s\S]*?allow create:[\s\S]*?allow update:/);
        expect(convBlock).not.toBeNull();
        expect(convBlock![0]).toContain("get('hostel', '')");
    });
});
