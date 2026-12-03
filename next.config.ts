import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  allowedDevOrigins: ['10.5.78.6', 'localhost', '127.0.0.1'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.dicebear.com',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
      },
      {
        // Narrowed from wildcard *.firebasestorage.app → project-specific bucket only
        protocol: 'https',
        hostname: 'swapsociety-12531.firebasestorage.app',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },

  // ── Security Headers ───────────────────────────────────────────────────
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(self)',
          },
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Fix 2: no 'unsafe-inline' / 'unsafe-eval' in script-src. The only
              // inline script (theme bootstrap in layout.tsx) is pinned by its
              // sha256 hash; middleware.ts adds a per-request nonce for Next's
              // own inline bootstrap scripts. Keep in sync with middleware.
              "script-src 'self' https://apis.google.com https://*.firebaseio.com https://www.youtube.com https://s.ytimg.com 'sha256-dxntZIYhC6eEsY7Ha2zUOT/h2l6LscRRbUpM5nMVIrg='",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "img-src 'self' data: blob: https://api.dicebear.com https://lh3.googleusercontent.com https://firebasestorage.googleapis.com https://swapsociety-12531.firebasestorage.app https://images.unsplash.com https://res.cloudinary.com https://i.ytimg.com",
              "media-src 'self' blob:",
              "font-src 'self' https://fonts.gstatic.com",
              "connect-src 'self' https://o4512511970639872.ingest.us.sentry.io https://*.googleapis.com https://*.firebaseio.com https://*.firebase.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.cloudfunctions.net https://us.i.posthog.com https://api.cloudinary.com https://www.youtube.com",
              "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.youtube.com https://www.youtube-nocookie.com",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default (process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
    ? withSentryConfig(nextConfig, {
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        // Silent so a missing token (or a blocked postinstall) never fails
        // the build — source-map upload is skipped and errors still flow.
        silent: true,
    })
    : nextConfig);
