import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    optimizedCloudinaryUrl,
    formatBytes,
    computeTargetSize,
    isCloudinaryConfigured,
    uploadImageToCloudinary,
    compressImageFile,
    cloudinaryAccounts,
    pickCloudinaryAccount,
    resetCloudinaryRotation,
    cloudinaryAccountForHostel,
    isLiveTestHostel,
    normalizeHostel,
    LIVE_TEST_HOSTELS,
    TEST_RUN_WAIT_MESSAGE,
} from '@/lib/cloudinary';

// Cloudinary listing photos (no-card image uploads). The pure helpers and
// the upload call are tested here with a mocked fetch; the full
// compress -> upload -> listing flow is covered by
// tests/e2e/cloudinary-images.e2e.test.ts (emulators, fetch mocked).
describe('Cloudinary listing photos', () => {
    const savedEnv: Record<string, string | undefined> = {};

    beforeEach(() => {
        savedEnv.CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
        savedEnv.PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
        process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = 'pkezloez';
        process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET = 'swap-society-listings';
    });

    afterEach(() => {
        if (savedEnv.CLOUD_NAME === undefined) delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
        else process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME = savedEnv.CLOUD_NAME;
        if (savedEnv.PRESET === undefined) delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
        else process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET = savedEnv.PRESET;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    describe('formatBytes', () => {
        it('formats bytes, KB and MB the way the preview size line shows them', () => {
            expect(formatBytes(0)).toBe('0 B');
            expect(formatBytes(512)).toBe('512 B');
            expect(formatBytes(1536)).toBe('1.5 KB');
            expect(formatBytes(380 * 1024)).toBe('380 KB');
            expect(formatBytes(2.4 * 1024 * 1024)).toBe('2.4 MB');
            expect(formatBytes(-1)).toBe('0 B');
        });
    });

    describe('computeTargetSize', () => {
        it('caps the longest edge at 1600px, keeps aspect ratio, never upscales', () => {
            expect(computeTargetSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
            expect(computeTargetSize(1000, 2000)).toEqual({ width: 800, height: 1600 });
            expect(computeTargetSize(800, 600)).toEqual({ width: 800, height: 600 });
            expect(computeTargetSize(1600, 1600)).toEqual({ width: 1600, height: 1600 });
            expect(computeTargetSize(0, 0)).toEqual({ width: 0, height: 0 });
        });
    });

    describe('optimizedCloudinaryUrl', () => {
        const plain =
            'https://res.cloudinary.com/pkezloez/image/upload/v1760000000/swap-society/listings/test.jpg';

        it('adds f_auto,q_auto and the width to a plain Cloudinary URL', () => {
            expect(optimizedCloudinaryUrl(plain)).toBe(
                'https://res.cloudinary.com/pkezloez/image/upload/f_auto,q_auto,w_800/v1760000000/swap-society/listings/test.jpg'
            );
            expect(optimizedCloudinaryUrl(plain, 1200)).toContain('f_auto,q_auto,w_1200');
        });

        it('leaves an already-transformed URL alone', () => {
            const transformed =
                'https://res.cloudinary.com/pkezloez/image/upload/f_auto,q_auto,w_800/v1760000000/swap-society/listings/test.jpg';
            expect(optimizedCloudinaryUrl(transformed)).toBe(transformed);
        });

        it('leaves non-Cloudinary URLs (Unsplash defaults, data URLs) alone', () => {
            const unsplash = 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=600&q=80';
            expect(optimizedCloudinaryUrl(unsplash)).toBe(unsplash);
            const dataUrl = 'data:image/jpeg;base64,/9j/4AAQ';
            expect(optimizedCloudinaryUrl(dataUrl)).toBe(dataUrl);
            expect(optimizedCloudinaryUrl('')).toBe('');
        });
    });

    describe('isCloudinaryConfigured', () => {
        it('is true when both public values are present, false otherwise', () => {
            expect(isCloudinaryConfigured()).toBe(true);
            delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
            expect(isCloudinaryConfigured()).toBe(false);
            process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET = 'swap-society-listings';
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
            expect(isCloudinaryConfigured()).toBe(false);
        });
    });

    describe('uploadImageToCloudinary', () => {
        const secureUrl =
            'https://res.cloudinary.com/pkezloez/image/upload/v1760000000/swap-society/listings/test.jpg';

        it('POSTs the file + unsigned preset and returns secure_url/public_id', async () => {
            const fetchMock = vi.fn(async () => ({
                ok: true,
                json: async () => ({
                    secure_url: secureUrl,
                    public_id: 'swap-society/listings/test',
                }),
            }));
            vi.stubGlobal('fetch', fetchMock);

            const blob = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
            const out = await uploadImageToCloudinary(blob, 'photo.jpg');
            expect(out).toEqual({ secureUrl, publicId: 'swap-society/listings/test' });

            expect(fetchMock).toHaveBeenCalledTimes(1);
            const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
            expect(url).toBe('https://api.cloudinary.com/v1_1/pkezloez/image/upload');
            expect(init.method).toBe('POST');
            const form = init.body as FormData;
            expect(form.get('upload_preset')).toBe('swap-society-listings');
            // The folder is passed explicitly: the preset's folder setting
            // was not applied in the live smoke test.
            expect(form.get('folder')).toBe('swap-society/listings');
            const uploaded = form.get('file');
            expect(uploaded).toBeInstanceOf(Blob);
            expect((uploaded as Blob).size).toBe(100);
        });

        it('throws a readable error when Cloudinary rejects the upload', async () => {
            vi.stubGlobal(
                'fetch',
                vi.fn(async () => ({
                    ok: false,
                    status: 400,
                    json: async () => ({ error: { message: 'Invalid upload preset' } }),
                }))
            );
            await expect(
                uploadImageToCloudinary(new Blob(['x']), 'photo.jpg')
            ).rejects.toThrow('Invalid upload preset');
        });

        it('throws when Cloudinary is not configured', async () => {
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
            await expect(
                uploadImageToCloudinary(new Blob(['x']), 'photo.jpg')
            ).rejects.toThrow('not configured');
        });
    });

    describe('two-account round-robin (pkezloez + quebqzhz)', () => {
        beforeEach(() => {
            process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2 = 'quebqzhz';
            process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_2 = 'swap-society-listings';
            resetCloudinaryRotation();
        });

        afterEach(() => {
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_2;
        });

        it('lists both configured accounts in order', () => {
            expect(cloudinaryAccounts()).toEqual([
                { cloudName: 'pkezloez', preset: 'swap-society-listings' },
                { cloudName: 'quebqzhz', preset: 'swap-society-listings' },
            ]);
        });

        it('alternates accounts on consecutive picks', () => {
            expect(pickCloudinaryAccount()?.cloudName).toBe('pkezloez');
            expect(pickCloudinaryAccount()?.cloudName).toBe('quebqzhz');
            expect(pickCloudinaryAccount()?.cloudName).toBe('pkezloez');
        });

        it('falls back to the single account when the second is not configured', () => {
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2;
            expect(cloudinaryAccounts()).toEqual([
                { cloudName: 'pkezloez', preset: 'swap-society-listings' },
            ]);
            expect(pickCloudinaryAccount()?.cloudName).toBe('pkezloez');
            expect(pickCloudinaryAccount()?.cloudName).toBe('pkezloez');
        });

        it('uploads alternate between the two accounts', async () => {
            const fetchMock = vi.fn(async () => ({
                ok: true,
                json: async () => ({
                    secure_url:
                        'https://res.cloudinary.com/pkezloez/image/upload/v1/swap-society/listings/t.jpg',
                    public_id: 'swap-society/listings/t',
                }),
            }));
            vi.stubGlobal('fetch', fetchMock);
            const blob = new Blob([new Uint8Array(10)], { type: 'image/jpeg' });
            await uploadImageToCloudinary(blob, 'a.jpg');
            await uploadImageToCloudinary(blob, 'b.jpg');
            const urls = fetchMock.mock.calls.map((c) => c[0] as string);
            expect(urls).toEqual([
                'https://api.cloudinary.com/v1_1/pkezloez/image/upload',
                'https://api.cloudinary.com/v1_1/quebqzhz/image/upload',
            ]);
        });
    });

    describe('four-account per-hostel routing (test run)', () => {
        beforeEach(() => {
            process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2 = 'quebqzhz';
            process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_2 = 'swap-society-listings';
            process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_3 = 'xnlmuwx5';
            process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_3 = 'swap-society-listings';
            process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_4 = 'mvwqsaq7';
            process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_4 = 'swap-society-listings';
            resetCloudinaryRotation();
        });

        afterEach(() => {
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_2;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_2;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_3;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_3;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_4;
            delete process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET_4;
        });

        it('lists all four configured accounts in order', () => {
            expect(cloudinaryAccounts()).toEqual([
                { cloudName: 'pkezloez', preset: 'swap-society-listings' },
                { cloudName: 'quebqzhz', preset: 'swap-society-listings' },
                { cloudName: 'xnlmuwx5', preset: 'swap-society-listings' },
                { cloudName: 'mvwqsaq7', preset: 'swap-society-listings' },
            ]);
        });

        it('routes uploads by hostel, not round-robin', () => {
            expect(cloudinaryAccountForHostel('Vedavati')?.cloudName).toBe('pkezloez');
            expect(cloudinaryAccountForHostel('Ganga A')?.cloudName).toBe('quebqzhz');
            expect(cloudinaryAccountForHostel('Ganga')?.cloudName).toBe('quebqzhz');
            expect(cloudinaryAccountForHostel('Saraswati (NH)')?.cloudName).toBe('xnlmuwx5');
            expect(cloudinaryAccountForHostel('Saraswati')?.cloudName).toBe('xnlmuwx5');
            expect(cloudinaryAccountForHostel('Bhramaputra (Ganga B)')?.cloudName).toBe('mvwqsaq7');
            expect(cloudinaryAccountForHostel('Brahmaputra (Ganga B)')?.cloudName).toBe('mvwqsaq7');
            expect(cloudinaryAccountForHostel('Bhramaputra')?.cloudName).toBe('mvwqsaq7');
            expect(cloudinaryAccountForHostel('Ganga B')?.cloudName).toBe('quebqzhz');
        });

        it('matching is case- and whitespace-insensitive', () => {
            expect(cloudinaryAccountForHostel('  vedavati  ')?.cloudName).toBe('pkezloez');
            expect(cloudinaryAccountForHostel('SARASWATI (NH)')?.cloudName).toBe('xnlmuwx5');
            expect(cloudinaryAccountForHostel('  BHRAMAPUTRA (GANGA B)  ')?.cloudName).toBe('mvwqsaq7');
            expect(normalizeHostel('  Ganga   A ')).toBe('ganga a');
        });

        it('returns null for non-live hostels, so no photo lands on the wrong account', () => {
            for (const hostel of [
                'Tista',
                'Yamuna',
                'Krishna',
                'Kavari',
                'Godavari',
                'Dharmavatara',
                'Narmada',
                '',
                '   ',
            ]) {
                expect(cloudinaryAccountForHostel(hostel)).toBeNull();
                expect(isLiveTestHostel(hostel)).toBe(false);
            }
        });

        it('returns null for a live hostel whose account is not configured', () => {
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_3;
            expect(isLiveTestHostel('Saraswati (NH)')).toBe(true);
            expect(cloudinaryAccountForHostel('Saraswati (NH)')).toBeNull();
            // The other hostels are unaffected.
            expect(cloudinaryAccountForHostel('Vedavati')?.cloudName).toBe('pkezloez');
            expect(cloudinaryAccountForHostel('Ganga A')?.cloudName).toBe('quebqzhz');
            delete process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME_4;
            expect(isLiveTestHostel('Bhramaputra (Ganga B)')).toBe(true);
            expect(cloudinaryAccountForHostel('Bhramaputra (Ganga B)')).toBeNull();
        });

        it('the live set is exactly the four test-run hostels', () => {
            expect([...LIVE_TEST_HOSTELS]).toEqual(['Vedavati', 'Ganga A', 'Saraswati (NH)', 'Bhramaputra (Ganga B)']);
            for (const hostel of LIVE_TEST_HOSTELS) {
                expect(isLiveTestHostel(hostel)).toBe(true);
            }
        });

        it('the wait message is exactly the not-available wording', () => {
            expect(TEST_RUN_WAIT_MESSAGE).toBe('We are not available right now for you.');
        });

        it('an explicit hostel account posts to that account only', async () => {
            const fetchMock = vi.fn(async () => ({
                ok: true,
                json: async () => ({
                    secure_url:
                        'https://res.cloudinary.com/xnlmuwx5/image/upload/v1/swap-society/listings/t.jpg',
                    public_id: 'swap-society/listings/t',
                }),
            }));
            vi.stubGlobal('fetch', fetchMock);
            const blob = new Blob([new Uint8Array(10)], { type: 'image/jpeg' });
            const account = cloudinaryAccountForHostel('Saraswati (NH)');
            expect(account?.cloudName).toBe('xnlmuwx5');
            await uploadImageToCloudinary(blob, 'a.jpg', account ?? undefined);
            const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
            expect(url).toBe('https://api.cloudinary.com/v1_1/xnlmuwx5/image/upload');
        });
    });

    describe('compressImageFile', () => {
        it('returns the original untouched when there is no DOM (SSR/node)', async () => {
            const file = new File([new Uint8Array(5000)], 'photo.jpg', { type: 'image/jpeg' });
            const out = await compressImageFile(file);
            expect(out.file).toBe(file);
            expect(out.originalSize).toBe(5000);
            expect(out.compressedSize).toBe(5000);
        });

        it('compresses a large photo to 1600px WebP and reports both sizes', async () => {
            // Minimal DOM stubs: a 4000x3000 image, a canvas whose toBlob
            // returns a 1000-byte WebP blob.
            class FakeImage {
                width = 4000;
                height = 3000;
                naturalWidth = 4000;
                naturalHeight = 3000;
                onload: (() => void) | null = null;
                onerror: (() => void) | null = null;
                set src(_value: string) {
                    queueMicrotask(() => {
                        this.onload?.();
                    });
                }
            }
            const fakeCtx = { drawImage: vi.fn() };
            const fakeCanvas = {
                width: 0,
                height: 0,
                getContext: () => fakeCtx,
                toBlob: (cb: (blob: Blob | null) => void, type?: string) => {
                    cb(new Blob([new Uint8Array(1000)], { type: type ?? 'image/jpeg' }));
                },
            };
            vi.stubGlobal('Image', FakeImage);
            vi.stubGlobal('document', { createElement: () => fakeCanvas });

            const file = new File([new Uint8Array(5000)], 'photo.jpg', { type: 'image/jpeg' });
            const out = await compressImageFile(file);
            expect(out.originalSize).toBe(5000);
            expect(out.compressedSize).toBe(1000);
            expect(out.width).toBe(1600);
            expect(out.height).toBe(1200);
            expect(out.file.type).toBe('image/webp');
            expect(out.file.name).toBe('photo.webp');
            expect(out.previewUrl.startsWith('blob:')).toBe(true);
            expect(fakeCtx.drawImage).toHaveBeenCalledTimes(1);
        });

        it('keeps the original when compression would make the file bigger', async () => {
            class FakeImage {
                width = 4000;
                height = 3000;
                naturalWidth = 4000;
                naturalHeight = 3000;
                onload: (() => void) | null = null;
                onerror: (() => void) | null = null;
                set src(_value: string) {
                    queueMicrotask(() => {
                        this.onload?.();
                    });
                }
            }
            const fakeCanvas = {
                width: 0,
                height: 0,
                getContext: () => ({ drawImage: () => {} }),
                toBlob: (cb: (blob: Blob | null) => void, type?: string) => {
                    // "Compressed" output bigger than the 500-byte original.
                    cb(new Blob([new Uint8Array(1000)], { type: type ?? 'image/jpeg' }));
                },
            };
            vi.stubGlobal('Image', FakeImage);
            vi.stubGlobal('document', { createElement: () => fakeCanvas });

            const file = new File([new Uint8Array(500)], 'tiny.jpg', { type: 'image/jpeg' });
            const out = await compressImageFile(file);
            expect(out.file).toBe(file);
            expect(out.compressedSize).toBe(500);
        });
    });
});
