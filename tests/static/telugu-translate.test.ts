import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { lookupInstantTelugu, shouldSkipTranslation } from '@/lib/i18n/telugu';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
    return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

describe('English <-> Telugu Website Translation Contracts', () => {
    it('translates core UI strings and dynamic count/hostel patterns instantaneously', () => {
        expect(lookupInstantTelugu('Explore Marketplace')).toBe('మార్కెట్‌ప్లేస్ చూడండి');
        expect(lookupInstantTelugu('Essentials')).toBe('నిత్యావసరాలు');
        expect(lookupInstantTelugu('Black Market')).toBe('బ్లాక్ మార్కెట్');
        expect(lookupInstantTelugu('  Explore  ')).toBe('  అన్వేషించండి  ');
        expect(lookupInstantTelugu('2 items in Bhramaputra (Ganga B)')).toBe('Bhramaputra (Ganga B)లో 2 వస్తువులు');
        expect(lookupInstantTelugu('0 items')).toBe('0 వస్తువులు');
        expect(lookupInstantTelugu('No essentials in Vedavati yet')).toBe('Vedavatiలో ఇంకా నిత్యావసరాలు లేవు');
    });

    it('skips pure numbers, currency, symbols, emails, URLs, and already-Telugu text', () => {
        expect(shouldSkipTranslation('123')).toBe(true);
        expect(shouldSkipTranslation('₹500')).toBe(true);
        expect(shouldSkipTranslation('11:20 PM')).toBe(true);
        expect(shouldSkipTranslation('test@college.edu.in')).toBe(true);
        expect(shouldSkipTranslation('https://swapsociety.app')).toBe(true);
        expect(shouldSkipTranslation('https://swap-society.vercel.app')).toBe(true);
        expect(shouldSkipTranslation('నిత్యావసరాలు')).toBe(true);
        expect(shouldSkipTranslation('Explore Marketplace')).toBe(false);
    });

    it('Fix 10: /api/translate is rate-limited per IP with a small batch, short texts and a body cap', () => {
        const route = readSrc('src/app/api/translate/route.ts');
        expect(route).toContain('RATE_LIMIT_MAX_REQUESTS');
        expect(route).toContain('MAX_BODY_BYTES');
        expect(route).toContain('429');
        expect(route).not.toContain('MAX_BATCH = 60');
        expect(route).toContain('MAX_BATCH = 20');
        expect(route).not.toContain('MAX_TEXT_LENGTH = 2000');
        const provider = readSrc('src/components/providers/LanguageProvider.tsx');
        expect(provider).toContain('slice(0, 20)');
        expect(provider).not.toContain('slice(0, 60)');
    });

    it('wires LanguageProvider into layout.tsx and renders top-bar toggle in Navbar.tsx without altering font styles', () => {
        const layoutSrc = readSrc('src/app/layout.tsx');
        expect(layoutSrc).toContain('LanguageProvider');

        const navbarSrc = readSrc('src/components/layout/Navbar.tsx');
        expect(navbarSrc).toContain('useLanguage');
        expect(navbarSrc).toContain('toggleLanguage');
        expect(navbarSrc).toContain('data-no-translate="true"');
        expect(navbarSrc).toContain('EN');
        expect(navbarSrc).toContain('తె');

        const providerSrc = readSrc('src/components/providers/LanguageProvider.tsx');
        expect(providerSrc).not.toContain('fontFamily');
        expect(providerSrc).not.toContain('<font');
        expect(providerSrc).toContain('/api/translate');
        expect(providerSrc).toContain('MutationObserver');

        expect(fs.existsSync(path.resolve(ROOT, 'src/app/api/translate/route.ts'))).toBe(true);
    });
});
