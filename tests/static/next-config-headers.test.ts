import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import nextConfig from '../../next.config';

interface HeaderEntry {
    key: string;
    value: string;
}

function parseCspDirectives(cspValue: string): Map<string, string> {
    const map = new Map<string, string>();
    for (const part of cspValue.split(';')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const spaceIdx = trimmed.indexOf(' ');
        if (spaceIdx === -1) {
            map.set(trimmed, '');
        } else {
            map.set(trimmed.slice(0, spaceIdx), trimmed.slice(spaceIdx + 1).trim());
        }
    }
    return map;
}

async function getCatchAllHeaders(): Promise<Map<string, string>> {
    expect(typeof nextConfig.headers).toBe('function');
    const ruleGroups = await nextConfig.headers!();
    const catchAll = ruleGroups.find((g) => g.source === '/(.*)');
    expect(catchAll).toBeDefined();
    const map = new Map<string, string>();
    for (const h of catchAll!.headers as HeaderEntry[]) {
        map.set(h.key, h.value);
    }
    return map;
}

function parseSemver(versionSpec: string): [number, number, number] {
    const cleaned = versionSpec.replace(/^[^\d]*/, '');
    const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10) || 0);
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isAtLeastSemver(actual: string, min: [number, number, number]): boolean {
    const [a0, a1, a2] = parseSemver(actual);
    if (a0 !== min[0]) return a0 > min[0];
    if (a1 !== min[1]) return a1 > min[1];
    return a2 >= min[2];
}

describe('E2E-F13: Next Config Security Headers, Image Bucket & Dependencies', () => {
    // Tier 1: Feature Coverage
    it('T1-F13-01: next.config.ts sets all 6 required security headers on /(.*)', async () => {
        const headers = await getCatchAllHeaders();
        expect(headers.get('X-Frame-Options')).toBe('DENY');
        expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
        expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
        expect(headers.get('Permissions-Policy')).toBeTruthy();
        expect(headers.get('Strict-Transport-Security')).toContain('max-age=');
        expect(headers.get('Content-Security-Policy')).toBeTruthy();
    });

    it('T1-F13-02: next.config.ts remotePatterns uses exact swapsociety-12531.firebasestorage.app bucket', () => {
        const patterns = nextConfig.images?.remotePatterns ?? [];
        const hostnames = patterns.map((p) => p.hostname);
        expect(hostnames).toContain('swapsociety-12531.firebasestorage.app');
        expect(hostnames).not.toContain('*.firebasestorage.app');
    });

    it('T1-F13-05a: package.json pins next and eslint-config-next >= 16.4.6', () => {
        const pkgRaw = fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8');
        const pkg = JSON.parse(pkgRaw) as {
            dependencies: Record<string, string>;
            devDependencies: Record<string, string>;
        };
        expect(isAtLeastSemver(pkg.dependencies.next ?? '0.0.0', [16, 4, 6])).toBe(true);
        expect(isAtLeastSemver(pkg.devDependencies['eslint-config-next'] ?? '0.0.0', [16, 4, 6])).toBe(true);
    });

    it('T1-F13-05b: globals.css contains zero external fonts.googleapis.com @import', () => {
        const css = fs.readFileSync(path.resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
        expect(css).not.toMatch(/@import\s+url\(['"]?https:\/\/fonts\.googleapis\.com/i);
        expect(css).not.toContain('fonts.googleapis.com');
    });

    it('T1-F13-05c: layout.tsx loads self-hosted fonts via next/font/google and configures metadataBase', () => {
        const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/app/layout.tsx'), 'utf8');
        expect(layout).toContain("from 'next/font/google'");
        expect(layout).toContain('Caveat');
        expect(layout).toContain('Plus_Jakarta_Sans');
        expect(layout).toContain('Space_Grotesk');
        expect(layout).toContain('metadataBase');
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F13-03a: CSP forbids object-src (none) and restricts base-uri and form-action to self', async () => {
        const headers = await getCatchAllHeaders();
        const csp = parseCspDirectives(headers.get('Content-Security-Policy') ?? '');
        expect(csp.get('object-src')).toBe("'none'");
        expect(csp.get('base-uri')).toBe("'self'");
        expect(csp.get('form-action')).toBe("'self'");
        expect(csp.get('default-src')).toBe("'self'");
    });

    it('T2-F13-03b: CSP img-src allows exact storage bucket and never wildcard *.firebasestorage.app', async () => {
        const headers = await getCatchAllHeaders();
        const csp = parseCspDirectives(headers.get('Content-Security-Policy') ?? '');
        const imgSrc = csp.get('img-src') ?? '';
        expect(imgSrc).toContain('https://swapsociety-12531.firebasestorage.app');
        expect(imgSrc).not.toContain('*.firebasestorage.app');
    });

    it('T2-F13-03c: HSTS enforces >= 1 year max-age with includeSubDomains and preload', async () => {
        const headers = await getCatchAllHeaders();
        const hsts = headers.get('Strict-Transport-Security') ?? '';
        const match = hsts.match(/max-age=(\d+)/);
        expect(match).not.toBeNull();
        expect(Number(match![1])).toBeGreaterThanOrEqual(31_536_000);
        expect(hsts).toContain('includeSubDomains');
        expect(hsts).toContain('preload');
    });

    it('T2-F13-04a: remotePatterns contains zero wildcard hostnames across all entries', () => {
        const patterns = nextConfig.images?.remotePatterns ?? [];
        expect(patterns.length).toBeGreaterThan(0);
        for (const p of patterns) {
            expect(p.protocol).toBe('https');
            expect(p.hostname.includes('*')).toBe(false);
        }
    });

    // Fix 2 (CSP regression): script-src must never contain unsafe-inline
    // or unsafe-eval again; the theme bootstrap script is pinned by hash.
    it('T2-F13-05: CSP script-src contains neither unsafe-inline nor unsafe-eval and pins the theme script by hash', async () => {
        const headers = await getCatchAllHeaders();
        const csp = parseCspDirectives(headers.get('Content-Security-Policy') ?? '');
        const scriptSrc = csp.get('script-src') ?? '';
        expect(scriptSrc).not.toContain('unsafe-inline');
        expect(scriptSrc).not.toContain('unsafe-eval');
        expect(scriptSrc).toContain('sha256-dxntZIYhC6eEsY7Ha2zUOT/h2l6LscRRbUpM5nMVIrg=');
    });

    // Fix 8 (CSP omits Cloudinary): listing photos and uploads must be
    // allowed by the policy in both CSP definitions.
    it('T2-F13-06: CSP allows Cloudinary photo rendering and uploads', async () => {
        const headers = await getCatchAllHeaders();
        const csp = parseCspDirectives(headers.get('Content-Security-Policy') ?? '');
        expect(csp.get('img-src') ?? '').toContain('https://res.cloudinary.com');
        expect(csp.get('connect-src') ?? '').toContain('https://api.cloudinary.com');
        const middleware = fs.readFileSync(path.resolve(process.cwd(), 'src/middleware.ts'), 'utf8');
        expect(middleware).toContain('https://res.cloudinary.com');
        expect(middleware).toContain('https://api.cloudinary.com');
    });

    it('T2-F13-07: middleware CSP is nonce-based with strict-dynamic and no unsafe-inline in script-src', () => {
        const middleware = fs.readFileSync(path.resolve(process.cwd(), 'src/middleware.ts'), 'utf8');
        expect(middleware).toContain("x-nonce");
        expect(middleware).toContain('strict-dynamic');
        expect(middleware).toContain('sha256-dxntZIYhC6eEsY7Ha2zUOT/h2l6LscRRbUpM5nMVIrg=');
        const scriptLine = middleware.split('\n').find((l) => l.includes('script-src')) ?? '';
        expect(scriptLine).not.toContain('unsafe-inline');
        expect(scriptLine).not.toContain('unsafe-eval');
    });

    it('T2-F13-08: RootLayout reads x-nonce via headers() so Next.js attaches nonces dynamically across all pages', () => {
        const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/app/layout.tsx'), 'utf8');
        expect(layout).toContain("from 'next/headers'");
        expect(layout).toContain("x-nonce");
        expect(layout).toContain('nonce={nonce}');
    });

    it('T2-F13-04b: Permissions-Policy allows camera for self and disables microphone', async () => {
        const headers = await getCatchAllHeaders();
        const policy = headers.get('Permissions-Policy') ?? '';
        expect(policy).toContain('camera=(self)');
        expect(policy).toContain('microphone=()');
    });
});
