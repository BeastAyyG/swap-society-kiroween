import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import manifest from '@/app/manifest';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function readPngHeader(filePath: string): { magicValid: boolean; chunkType: string; width: number; height: number; byteLength: number } {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 24) {
        throw new Error(`File ${filePath} is too small (${buf.length} bytes) to be a valid PNG`);
    }
    const magicValid = buf.subarray(0, 8).equals(PNG_MAGIC);
    const chunkType = buf.subarray(12, 16).toString('ascii');
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return { magicValid, chunkType, width, height, byteLength: buf.length };
}

describe('E2E-F8: E-9 Manifest Icons & Web App Manifest', () => {
    // Tier 1: Feature Coverage
    it('T1-F8-01: public/icon-192.png exists and is a valid 192x192 PNG', () => {
        const iconPath = path.join(PUBLIC_DIR, 'icon-192.png');
        expect(fs.existsSync(iconPath)).toBe(true);
        const info = readPngHeader(iconPath);
        expect(info.magicValid).toBe(true);
        expect(info.chunkType).toBe('IHDR');
        expect(info.width).toBe(192);
        expect(info.height).toBe(192);
        expect(info.byteLength).toBeGreaterThan(100);
    });

    it('T1-F8-02: public/icon-512.png exists and is a valid 512x512 PNG', () => {
        const iconPath = path.join(PUBLIC_DIR, 'icon-512.png');
        expect(fs.existsSync(iconPath)).toBe(true);
        const info = readPngHeader(iconPath);
        expect(info.magicValid).toBe(true);
        expect(info.chunkType).toBe('IHDR');
        expect(info.width).toBe(512);
        expect(info.height).toBe(512);
        expect(info.byteLength).toBeGreaterThan(100);
    });

    it('T1-F8-03: manifest() declares /icon-192.png and /icon-512.png with image/png', () => {
        const m = manifest();
        const icons = m.icons ?? [];
        expect(icons).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }),
                expect.objectContaining({ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }),
            ])
        );
    });

    it('T1-F8-04: manifest() includes a maskable icon entry for /icon-512.png', () => {
        const m = manifest();
        const icons = m.icons ?? [];
        expect(icons).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    src: '/icon-512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                }),
            ])
        );
    });

    it('T1-F8-05: every icon src in manifest() resolves to an existing non-empty file under public/', () => {
        const m = manifest();
        const icons = m.icons ?? [];
        expect(icons.length).toBeGreaterThanOrEqual(3);
        for (const icon of icons) {
            const rel = icon.src.replace(/^\/+/, '');
            const fullPath = path.join(PUBLIC_DIR, rel);
            expect(fs.existsSync(fullPath)).toBe(true);
            expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
        }
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F8-01: rejects spoofed/non-PNG bytes and confirms both PNG files have authentic PNG IHDR chunks', () => {
        const fakeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        expect(fakeSvg.subarray(0, 8).equals(PNG_MAGIC)).toBe(false);

        for (const filename of ['icon-192.png', 'icon-512.png']) {
            const fullPath = path.join(PUBLIC_DIR, filename);
            expect(fs.existsSync(fullPath)).toBe(true);
            const buf = fs.readFileSync(fullPath);
            expect(buf.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
            expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
        }
    });

    it('T2-F8-02: icon dimensions are not swapped (192 is strictly 192x192, 512 is strictly 512x512)', () => {
        const info192 = readPngHeader(path.join(PUBLIC_DIR, 'icon-192.png'));
        const info512 = readPngHeader(path.join(PUBLIC_DIR, 'icon-512.png'));
        expect(info192.width).toBe(192);
        expect(info192.height).toBe(192);
        expect(info512.width).toBe(512);
        expect(info512.height).toBe(512);
    });

    it('T2-F8-03: manifest start_url, display, theme_color, and background_color are valid PWA metadata', () => {
        const m = manifest();
        expect(m.start_url).toBe('/');
        expect(m.display).toBe('standalone');
        expect(m.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(m.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    });

    it('T2-F8-04: no icon entry in manifest() references missing /icon-*.svg or non-PNG paths', () => {
        const m = manifest();
        const icons = m.icons ?? [];
        for (const icon of icons) {
            expect(icon.src.endsWith('.svg')).toBe(false);
            expect(icon.type).toBe('image/png');
        }
    });

    it('T2-F8-05: 512x512 icon includes both standard (any/default) and maskable purposes', () => {
        const m = manifest();
        const icons512 = (m.icons ?? []).filter((i) => i.sizes === '512x512');
        expect(icons512.some((i) => i.purpose === undefined || i.purpose === 'any')).toBe(true);
        expect(icons512.some((i) => i.purpose === 'maskable')).toBe(true);
    });
});
