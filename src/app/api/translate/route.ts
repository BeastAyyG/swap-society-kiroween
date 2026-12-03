import { NextRequest, NextResponse } from 'next/server';

// Fix 10: this route is an unauthenticated proxy to Google Translate,
// so it is rate-limited per IP and tightly bounded. There is no Firebase
// Admin SDK in the production bundle, so authentication is not verified
// here; instead the abuse surface is capped: small batches, short texts,
// a 64 KB body cap, and 30 requests per minute per IP (429 beyond that).
// The UI only ever sends short interface strings, so honest use fits
// easily inside these bounds.
const MAX_BATCH = 20;
const MAX_TEXT_LENGTH = 500;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_CACHE_SIZE = 2000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

const rateLimitHits = new Map<string, number[]>();

function clientIp(req: NextRequest): string {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
    return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

function isRateLimited(ip: string): boolean {
    const now = Date.now();
    const hits = (rateLimitHits.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (hits.length >= RATE_LIMIT_MAX_REQUESTS) {
        rateLimitHits.set(ip, hits);
        return true;
    }
    hits.push(now);
    rateLimitHits.set(ip, hits);
    return false;
}

const serverCache = new Map<string, string>();

function setCache(key: string, value: string) {
    if (serverCache.size >= MAX_CACHE_SIZE) {
        const firstKey = serverCache.keys().next().value;
        if (firstKey !== undefined) {
            serverCache.delete(firstKey);
        }
    }
    serverCache.set(key, value);
}

async function translateSingleToTelugu(text: string): Promise<string> {
    const trimmed = text.trim();
    if (!trimmed) return text;

    const cached = serverCache.get(trimmed);
    if (cached !== undefined) {
        return text.replace(trimmed, cached);
    }

    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=te&dt=t&q=${encodeURIComponent(trimmed)}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);

        const res = await fetch(url, {
            method: 'GET',
            signal: controller.signal,
            headers: {
                'Accept': 'application/json',
            },
        });
        clearTimeout(timer);

        if (!res.ok) {
            return text;
        }

        const data = (await res.json()) as unknown;
        if (!Array.isArray(data) || !Array.isArray(data[0])) {
            return text;
        }

        const translated = (data[0] as unknown[])
            .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
            .join('')
            .trim();

        if (!translated) {
            return text;
        }

        setCache(trimmed, translated);
        return text.replace(trimmed, translated);
    } catch {
        return text;
    }
}

export async function POST(req: NextRequest) {
    if (isRateLimited(clientIp(req))) {
        return NextResponse.json({ error: 'Too many translation requests. Please try again in a minute.' }, { status: 429 });
    }
    // Cap the request body before parsing it.
    const contentLength = req.headers.get('content-length');
    if (contentLength != null && Number(contentLength) > MAX_BODY_BYTES) {
        return NextResponse.json({ error: 'Request body too large' }, { status: 413 });
    }
    try {
        const rawBody = await req.text();
        if (rawBody.length > MAX_BODY_BYTES) {
            return NextResponse.json({ error: 'Request body too large' }, { status: 413 });
        }
        const body = JSON.parse(rawBody) as { texts?: unknown };
        if (!body || !Array.isArray(body.texts)) {
            return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
        }

        const uniqueTexts = Array.from(
            new Set(
                body.texts
                    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0 && t.length <= MAX_TEXT_LENGTH)
                    .slice(0, MAX_BATCH)
            )
        );

        const translations: Record<string, string> = {};

        // Translate in bounded chunks to avoid overwhelming upstream
        const CONCURRENCY = 8;
        for (let i = 0; i < uniqueTexts.length; i += CONCURRENCY) {
            const slice = uniqueTexts.slice(i, i + CONCURRENCY);
            const results = await Promise.all(
                slice.map(async (orig) => ({
                    orig,
                    translated: await translateSingleToTelugu(orig),
                }))
            );
            for (const { orig, translated } of results) {
                translations[orig] = translated;
            }
        }

        return NextResponse.json({ translations });
    } catch {
        return NextResponse.json({ error: 'Translation failed' }, { status: 500 });
    }
}
