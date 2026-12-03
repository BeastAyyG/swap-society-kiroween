// ── Analytics (PostHog) + error monitoring (Sentry) helpers ─────────────
// PostHog is OPT-IN ONLY. It is initialized with
// opt_out_capturing_by_default: true and session recording disabled, so
// nothing is captured until the user opts in (signup checkbox, consent
// gate, or the profile toggle) and nothing is recorded afterwards.
// Sentry (error monitoring) is separate: it runs by default when its DSN
// is present, with sendDefaultPii: false, and collects no personal data.
//
// Sanitized events only: the whitelisted events below carry a category and
// flags — never message text, descriptions, or contact details.

import posthog from 'posthog-js';
import { getAnalyticsConsent, setAnalyticsConsent } from './consent';

let posthogReady = false;

// Called from src/instrumentation-client.ts once posthog.init has run.
export function markPosthogReady(): void {
    posthogReady = true;
}

export function isPosthogReady(): boolean {
    return posthogReady;
}

export function hasAnalyticsOptedIn(): boolean {
    if (!posthogReady) return false;
    try {
        return posthog.has_opted_in_capturing();
    } catch {
        return false;
    }
}

// PostHog-only: apply an opt-in / opt-out choice. Does NOT touch the
// consent record — callers that persist the choice use
// setAnalyticsPreference below, or recordConsent + this.
export function applyAnalyticsCapture(uid: string, consented: boolean): void {
    if (!posthogReady || typeof window === 'undefined') return;
    try {
        if (consented) {
            posthog.opt_in_capturing();
            if (uid) posthog.identify(uid);
            // The first load happened while opted out, so fire one pageview
            // now that capturing is on.
            posthog.capture('$pageview');
        } else {
            posthog.opt_out_capturing();
            posthog.reset();
        }
    } catch {
        // Analytics must never break the app.
    }
}

// Full flow for the profile toggle: persist the choice, then apply it.
export async function setAnalyticsPreference(uid: string, consented: boolean): Promise<boolean> {
    const persisted = await setAnalyticsConsent(uid, consented);
    applyAnalyticsCapture(uid, consented);
    return persisted;
}

// Read the stored choice and apply it to PostHog (used after a fresh
// sign-in, when PostHog's own persisted opt state may have been cleared).
export async function syncAnalyticsPreference(uid: string): Promise<void> {
    if (!posthogReady || !uid) return;
    try {
        const consented = await getAnalyticsConsent(uid);
        applyAnalyticsCapture(uid, consented);
    } catch {
        // Analytics must never break the app.
    }
}

// Identify the signed-in user by Firebase UID only. No email, name,
// hostel, room number, or any other profile field is ever sent.
export function identifyAnalyticsUser(uid: string): void {
    if (!posthogReady || !uid || !hasAnalyticsOptedIn()) return;
    try {
        posthog.identify(uid);
    } catch {
        // ignore
    }
}

// Forget the current user (call on logout, after Firebase signOut).
export function resetAnalytics(): void {
    if (!posthogReady) return;
    try {
        posthog.reset();
    } catch {
        // ignore
    }
}

// ── Sanitized marketplace events ───────────────────────────────────────
// Only the two events below are ever sent, and only after opt-in. Each
// carries a category and flags — never message text, descriptions, prices
// tied to a person, or contact details.

export function trackListingCreated(
    category: string,
    listingType: string,
    isAuction: boolean
): void {
    if (!posthogReady || !hasAnalyticsOptedIn()) return;
    try {
        posthog.capture('listing_created', {
            category,
            listing_type: listingType,
            is_auction: isAuction,
        });
    } catch {
        // ignore
    }
}

export function trackBidPlaced(category: string): void {
    if (!posthogReady || !hasAnalyticsOptedIn()) return;
    try {
        posthog.capture('bid_placed', {
            category,
            is_auction: true,
        });
    } catch {
        // ignore
    }
}
