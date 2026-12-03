import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

const ORIGINAL_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

function restoreSiteUrl() {
    if (ORIGINAL_SITE_URL === undefined) {
        delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
        process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL_SITE_URL;
    }
}

describe('E2E-F13: SEO (robots.ts, sitemap.ts) & Navbar URL Encoding', () => {
    afterEach(() => {
        restoreSiteUrl();
    });

    // Tier 1: Feature Coverage
    it('T1-F13-03a: robots() respects NEXT_PUBLIC_SITE_URL for sitemap URL', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in';
        const r = robots();
        expect(r.sitemap).toBe('https://swapsociety.in/sitemap.xml');
    });

    it('T1-F13-03b: sitemap() uses NEXT_PUBLIC_SITE_URL and includes public landing/explore/auth routes', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in';
        const entries = sitemap();
        const urls = entries.map((e) => e.url);
        expect(urls).toContain('https://swapsociety.in');
        expect(urls).toContain('https://swapsociety.in/explore');
        expect(urls).toContain('https://swapsociety.in/auth/login');
        expect(urls).toContain('https://swapsociety.in/auth/signup');
    });

    it('T1-F13-03c: robots() disallows private and authenticated routes', () => {
        const r = robots();
        const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
        const disallow = Array.isArray(rules.disallow) ? rules.disallow : [rules.disallow ?? ''];
        for (const privatePath of ['/api/', '/auth/', '/messages', '/listing/create', '/my-listings', '/offers', '/wishlist', '/profile', '/confirm']) {
            expect(disallow).toContain(privatePath);
        }
    });

    it('T1-F13-04a: Navbar.tsx uses encodeURIComponent in all search query navigations and links', () => {
        const navbarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/layout/Navbar.tsx'), 'utf8');
        const matches = navbarSrc.match(/\/explore\?q=\$\{encodeURIComponent\(/g) ?? [];
        expect(matches.length).toBeGreaterThanOrEqual(4);
        expect(navbarSrc).not.toMatch(/\/explore\?q=\$\{(?!encodeURIComponent)/);
    });

    it('T1-F13-04b: encoding search query "a&b=c" yields /explore?q=a%26b%3Dc without parameter injection', () => {
        const query = 'a&b=c';
        const target = `/explore?q=${encodeURIComponent(query.trim())}`;
        expect(target).toBe('/explore?q=a%26b%3Dc');
        const parsed = new URL(`https://swapsociety.in${target}`);
        expect(parsed.searchParams.get('q')).toBe('a&b=c');
        expect(parsed.searchParams.get('b')).toBeNull();
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F13-01a: search query encoding handles ?, #, spaces, and INR symbol cleanly', () => {
        const tricky = 'mac book?x=1#top ₹500';
        const encoded = `/explore?q=${encodeURIComponent(tricky.trim())}`;
        expect(encoded).toContain('%3F');
        expect(encoded).toContain('%23');
        expect(encoded).toContain('%E2%82%B9');
        const parsed = new URL(`https://swapsociety.in${encoded}`);
        expect(parsed.searchParams.get('q')).toBe(tricky);
    });

    it('T2-F13-01b: Navbar category dropdown links do not emit unencoded spaces or special characters', () => {
        const navbarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/layout/Navbar.tsx'), 'utf8');
        const linkMatch = navbarSrc.match(/href=\{`\/explore\?category=\$\{([^}]+)\}`\}/);
        expect(linkMatch).not.toBeNull();
        const expr = linkMatch![1];

        const categoriesMatch = navbarSrc.match(/const\s+categories\s*=\s*\[([^\]]+)\]/);
        expect(categoriesMatch).not.toBeNull();
        const categories = Array.from(categoriesMatch![1].matchAll(/['"]([^'"]+)['"]/g)).map((m) => m[1]);
        expect(categories.length).toBeGreaterThan(0);

        if (!expr.includes('encodeURIComponent(')) {
            for (const cat of categories) {
                const lower = cat.toLowerCase();
                expect(encodeURIComponent(lower)).toBe(lower);
            }
        }

        // Verify encoding behavior for category strings containing spaces and '&'
        const specialCategory = 'Books & Notes';
        const encodedCategoryUrl = `/explore?category=${encodeURIComponent(specialCategory.toLowerCase())}`;
        expect(encodedCategoryUrl).toBe('/explore?category=books%20%26%20notes');
        const parsed = new URL(`https://swapsociety.in${encodedCategoryUrl}`);
        expect(parsed.searchParams.get('category')).toBe('books & notes');
    });

    it('T2-F13-02: sitemap() and robots() normalize trailing slash on NEXT_PUBLIC_SITE_URL without double slashes', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in/';
        const r = robots();
        const entries = sitemap();
        expect(r.sitemap).toBe('https://swapsociety.in/sitemap.xml');
        for (const entry of entries) {
            const withoutScheme = entry.url.replace(/^https?:\/\//, '');
            expect(withoutScheme.includes('//')).toBe(false);
        }
    });

    it('T2-F13-05a: sitemap() never exposes private routes (/messages, /listing/create, /offers, /my-listings, /profile, /wishlist)', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in';
        const urls = sitemap().map((e) => e.url);
        for (const forbidden of ['/messages', '/listing/create', '/offers', '/my-listings', '/profile', '/wishlist', '/confirm']) {
            expect(urls.some((u) => u.includes(forbidden))).toBe(false);
        }
    });

    it('T2-F13-05b: robots() and sitemap() fall back to https://swapsociety.app when NEXT_PUBLIC_SITE_URL is unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        const r = robots();
        const entries = sitemap();
        expect(r.sitemap).toBe('https://swapsociety.app/sitemap.xml');
        expect(entries.length).toBeGreaterThanOrEqual(4);
        for (const entry of entries) {
            expect(entry.url.startsWith('https://swapsociety.app')).toBe(true);
        }
    });
});
