// ── Client instrumentation: Sentry (error monitoring) + PostHog (analytics)
// Both SDKs initialize ONLY when their key is present. Sentry runs by
// default with no personal data (sendDefaultPii: false, no replay, no
// tracing, no profiling). PostHog starts OPTED OUT
// (opt_out_capturing_by_default) with session recording disabled, and only
// captures after the user opts in — see src/lib/analytics.ts.

import * as Sentry from '@sentry/nextjs';
import posthog from 'posthog-js';
import { applyAnalyticsCapture, markPosthogReady } from '@/lib/analytics';

// Required by the Sentry SDK for navigation instrumentation. Tracing is
// off (no tracesSampleRate), so this sends no spans — it only satisfies
// the SDK's expectation that the hook exists.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (sentryDsn) {
    Sentry.init({
        dsn: sentryDsn,
        // Never send personal data with error reports. No session replay,
        // no performance tracing, no profiling.
        sendDefaultPii: false,
    });
}

const posthogToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;
if (posthogToken && posthogHost) {
    posthog.init(posthogToken, {
        api_host: posthogHost,
        // Opted out until the user explicitly opts in (signup checkbox,
        // consent gate, or the profile toggle). No session recording, ever.
        opt_out_capturing_by_default: true,
        disable_session_recording: true,
        capture_pageview: 'history_change',
    });
    markPosthogReady();

    // Re-apply a previous opt-in from this device's consent record, in
    // case PostHog's own persisted opt state was cleared.
    try {
        const raw = localStorage.getItem('swapsociety_consent_record');
        const record = raw ? (JSON.parse(raw) as { uid?: unknown; analyticsConsent?: unknown }) : null;
        if (record?.analyticsConsent === true && typeof record.uid === 'string') {
            applyAnalyticsCapture(record.uid, true);
        }
    } catch {
        // Analytics must never break the app.
    }
}
