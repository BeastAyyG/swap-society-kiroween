import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import nextConfig from '../../next.config';
import { LEGAL_VERSION } from '../../src/lib/legal';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
    return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

function stripJsComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

async function getCsp(): Promise<string> {
    expect(typeof nextConfig.headers).toBe('function');
    const ruleGroups = await nextConfig.headers!();
    const catchAll = ruleGroups.find((g) => g.source === '/(.*)');
    expect(catchAll).toBeDefined();
    const csp = (catchAll!.headers as { key: string; value: string }[]).find(
        (h) => h.key === 'Content-Security-Policy'
    );
    expect(csp).toBeDefined();
    return csp!.value;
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

describe('E2E-F15: Sentry + PostHog observability with consent gating', () => {
    // Tier 1: Feature Coverage
    it('T1-F15-01: LEGAL_VERSION is 1.4 so existing users re-consent to the updated Privacy Notice', () => {
        expect(LEGAL_VERSION).toBe('1.4');
    });

    it('T1-F15-02: consent.ts carries a separate analyticsConsent flag + timestamp and opt-in/out helpers', () => {
        const consentSrc = stripJsComments(readSrc('src/lib/consent.ts'));
        expect(consentSrc).toContain('analyticsConsent');
        expect(consentSrc).toContain('analyticsConsentAt');
        expect(consentSrc).toContain('export async function getAnalyticsConsent');
        expect(consentSrc).toContain('export async function setAnalyticsConsent');
        // Opt-in is explicit: no server record, or a withdrawn record, means
        // "do not capture" — never a default-true.
        expect(consentSrc).toContain('withdrawnAt');
        expect(consentSrc).toContain("method === 'withdrawal'");
    });

    it('T1-F15-03: instrumentation-client.ts starts PostHog opted out with session recording disabled', () => {
        const clientSrc = stripJsComments(readSrc('src/instrumentation-client.ts'));
        expect(clientSrc).toContain('opt_out_capturing_by_default: true');
        expect(clientSrc).toContain('disable_session_recording: true');
        expect(clientSrc).toContain("capture_pageview: 'history_change'");
        expect(clientSrc).toContain('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN');
        expect(clientSrc).toContain('NEXT_PUBLIC_POSTHOG_HOST');
    });

    it('T1-F15-04: Sentry initializes with no personal data and no replay, tracing, or profiling', () => {
        for (const rel of [
            'src/instrumentation-client.ts',
            'src/sentry.server.config.ts',
            'src/sentry.edge.config.ts',
        ]) {
            const src = stripJsComments(readSrc(rel));
            expect(src).toContain('sendDefaultPii: false');
            expect(src).not.toContain('replayIntegration');
            expect(src).not.toContain('browserTracingIntegration');
            expect(src).not.toContain('profilingIntegration');
            expect(src).not.toContain('tracesSampleRate');
            expect(src).not.toContain('replaysSessionSampleRate');
        }
        const clientSrc = stripJsComments(readSrc('src/instrumentation-client.ts'));
        expect(clientSrc).toContain('NEXT_PUBLIC_SENTRY_DSN');
    });

    it('T1-F15-05: package.json pins @sentry/nextjs >= 10.75.2 (CVE-2026-114139) and installs posthog-js, not posthog-node', () => {
        const pkg = JSON.parse(readSrc('package.json')) as {
            dependencies: Record<string, string>;
        };
        const sentrySpec = pkg.dependencies['@sentry/nextjs'] ?? '0.0.0';
        const cleaned = sentrySpec.replace(/^[^\d]*/, '');
        const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10) || 0);
        const [major = 0, minor = 0, patch = 0] = parts;
        // >= 10.75.2 (or any 11.x): major > 10, or 10.x with minor > 75,
        // or 10.75 with patch >= 2.
        const atLeast =
            major > 10 || (major === 10 && (minor > 75 || (minor === 75 && patch >= 2)));
        expect(atLeast).toBe(true);
        expect(pkg.dependencies['posthog-js']).toBeTruthy();
        expect(pkg.dependencies['posthog-node']).toBeUndefined();
    });

    it('T1-F15-06: CSP connect-src allowlists the PostHog host and the Sentry ingest host', async () => {
        const csp = parseCspDirectives(await getCsp());
        const connectSrc = csp.get('connect-src') ?? '';
        expect(connectSrc).toContain('https://us.i.posthog.com');
        // The Sentry ingest host is region-qualified (ingest.us.sentry.io)
        // or plain (ingest.sentry.io) depending on the project region.
        expect(connectSrc).toMatch(/https:\/\/[a-z0-9-]+\.ingest\.([a-z]+\.)?sentry\.io/);
    });

    it('T1-F15-07: Privacy Notice no longer claims no trackers and discloses Sentry and PostHog as processors', () => {
        const privacySrc = readSrc('src/app/privacy/page.tsx');
        expect(privacySrc).not.toContain('We run no advertising or analytics trackers');
        expect(privacySrc).toContain('Sentry');
        expect(privacySrc).toContain('PostHog');
        expect(privacySrc).toContain('only when you opt in');
        expect(privacySrc).toContain('turn analytics off');
    });

    it('T1-F15-08: signup page and ConsentGate offer analytics as a separate, optional, unchecked-by-default checkbox', () => {
        const signupSrc = stripJsComments(readSrc('src/app/auth/signup/page.tsx'));
        expect(signupSrc).toContain('analyticsConsent');
        expect(signupSrc).toContain('useState(false)');
        expect(signupSrc).toContain('recordConsent(uid,');
        expect(signupSrc).toContain('applyAnalyticsCapture');

        const gateSrc = stripJsComments(readSrc('src/components/legal/ConsentGate.tsx'));
        expect(gateSrc).toContain('analytics');
        expect(gateSrc).toContain('applyAnalyticsCapture');
        // The checkbox is shown to signed-in users re-consenting, not
        // bundled into the visitor site-acceptance path.
        expect(gateSrc).toContain('{user &&');
    });

    it('T1-F15-09: profile page has a withdraw/re-enable analytics toggle wired to the consent record', () => {
        const profileSrc = stripJsComments(readSrc('src/app/profile/page.tsx'));
        expect(profileSrc).toContain('analyticsToggle');
        expect(profileSrc).toContain('getAnalyticsConsent');
        expect(profileSrc).toContain('setAnalyticsPreference');
        expect(profileSrc).toContain('Usage analytics (PostHog)');
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F15-01: analytics.ts gates every capture on opt-in and identifies by Firebase UID only', () => {
        const analyticsSrc = stripJsComments(readSrc('src/lib/analytics.ts'));
        expect(analyticsSrc).toContain('hasAnalyticsOptedIn');
        expect(analyticsSrc).toContain('posthog.identify(uid)');
        expect(analyticsSrc).toContain('opt_in_capturing');
        expect(analyticsSrc).toContain('opt_out_capturing');
        expect(analyticsSrc).toContain('posthog.reset');
        // No email, name, hostel, room, or phone is ever passed to identify.
        expect(analyticsSrc).not.toMatch(/posthog\.identify\([^)]*(email|displayName|phone|hostel|roomNumber)/);
    });

    it('T2-F15-02: the only analytics events are listing_created and bid_placed with category/flags — never message text, descriptions, or contact details', () => {
        const analyticsSrc = stripJsComments(readSrc('src/lib/analytics.ts'));
        const captureCalls = analyticsSrc.match(/posthog\.capture\([^;]*?\);/gs) ?? [];
        // $pageview (fired once after opt-in) plus the two marketplace events.
        expect(captureCalls.length).toBeGreaterThanOrEqual(3);
        for (const call of captureCalls) {
            expect(call).not.toMatch(/\bmessage\b/);
            expect(call).not.toMatch(/\bdescription\b/);
            expect(call).not.toMatch(/\bphone\b/);
            expect(call).not.toMatch(/\bemail\b/);
            expect(call).not.toMatch(/\btitle\b/);
            expect(call).not.toMatch(/\bprice\b/);
        }
        expect(analyticsSrc).toContain("posthog.capture('listing_created'");
        expect(analyticsSrc).toContain("posthog.capture('bid_placed'");
    });

    it('T2-F15-03: AuthProvider resets the analytics identity on logout', () => {
        const authSrc = stripJsComments(readSrc('src/components/providers/AuthProvider.tsx'));
        expect(authSrc).toContain('resetAnalytics');
        const logOutIdx = authSrc.indexOf('const logOut');
        expect(logOutIdx).toBeGreaterThan(-1);
        expect(authSrc.indexOf('resetAnalytics', logOutIdx)).toBeGreaterThan(logOutIdx);
    });

    it('T2-F15-04: .env.example lists all six observability variable names with no real values', () => {
        const envExample = readSrc('.env.example');
        for (const name of [
            'NEXT_PUBLIC_SENTRY_DSN',
            'SENTRY_ORG',
            'SENTRY_PROJECT',
            'SENTRY_AUTH_TOKEN',
            'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN',
            'NEXT_PUBLIC_POSTHOG_HOST',
        ]) {
            expect(envExample).toContain(`${name}=`);
        }
    });
});
