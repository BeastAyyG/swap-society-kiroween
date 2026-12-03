import { NextResponse, type NextRequest } from 'next/server';
import { FAREWELL_MODE } from '@/config/site-mode';

// Fix 2: nonce-based CSP for Next.js App Router. The baseline policy lives in
// next.config.ts (static, no unsafe-inline/unsafe-eval, theme-bootstrap hash).
// This middleware generates a per-request nonce and upgrades the enforced
// policy so Next's own inline bootstrap scripts (self.__next_f) are allowed
// while everything else stays hash/nonce-gated. Next.js automatically
// forwards the nonce from this request header to its own <script> tags.
//
// Keep the directive list in sync with next.config.ts. Cloudinary origins
// (fix 8) are included so listing photos render and uploads work under
// the live policy.

const THEME_SCRIPT_SHA256 = 'sha256-dxntZIYhC6eEsY7Ha2zUOT/h2l6LscRRbUpM5nMVIrg=';

function buildCsp(nonce: string): string {
    return [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' '${THEME_SCRIPT_SHA256}' 'strict-dynamic' https://apis.google.com https://*.firebaseio.com https://www.youtube.com https://s.ytimg.com`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: https://api.dicebear.com https://lh3.googleusercontent.com https://firebasestorage.googleapis.com https://swapsociety-12531.firebasestorage.app https://images.unsplash.com https://res.cloudinary.com https://i.ytimg.com",
        "media-src 'self' blob:",
        "font-src 'self' https://fonts.gstatic.com",
        "connect-src 'self' https://o4512511970639872.ingest.us.sentry.io https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.cloudfunctions.net https://us.i.posthog.com https://api.cloudinary.com https://www.youtube.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ].join('; ');
}

export function middleware(request: NextRequest) {
    const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
    const csp = buildCsp(nonce);

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    // Next.js reads this request header and applies the nonce to its own
    // inline scripts.
    requestHeaders.set('Content-Security-Policy', csp);

    const { pathname } = request.nextUrl;
    const isStaticOrAsset =
        pathname.startsWith('/api/') ||
        pathname.startsWith('/fonts/') ||
        pathname.startsWith('/stickers/') ||
        /\.(?:png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf|otf|mp4|xml|txt|webmanifest)$/i.test(pathname);

    let response: NextResponse;
    if (FAREWELL_MODE && pathname !== '/' && !isStaticOrAsset) {
        const rewriteUrl = request.nextUrl.clone();
        rewriteUrl.pathname = '/';
        rewriteUrl.search = '';
        response = NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
    } else {
        response = NextResponse.next({ request: { headers: requestHeaders } });
    }

    response.headers.set('Content-Security-Policy', csp);
    return response;
}

export const config = {
    matcher: [
        {
            source: '/((?!_next/static|_next/image|favicon.ico|icon-.*\\.png|images/|black-market/).*)',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
    ],
};
