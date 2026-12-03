'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { hasCurrentConsent, recordConsent } from '@/lib/consent';
import { applyAnalyticsCapture } from '@/lib/analytics';
import { LEGAL_VERSION } from '@/lib/legal';
import styles from './ConsentGate.module.css';

const SITE_COOKIE_KEY = 'swapsociety_cookies_accepted';
const LEGAL_READ_PATHS = ['/terms', '/privacy', '/auction-rules', '/grievance'];

function hasLocalSiteAcceptance(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        const stored = localStorage.getItem(SITE_COOKIE_KEY);
        if (stored === LEGAL_VERSION) return true;
        return document.cookie.split(';').some((c) => c.trim() === `${SITE_COOKIE_KEY}=${LEGAL_VERSION}`);
    } catch {
        return false;
    }
}

function saveLocalSiteAcceptance(): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(SITE_COOKIE_KEY, LEGAL_VERSION);
        document.cookie = `${SITE_COOKIE_KEY}=${LEGAL_VERSION}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
        // ignore storage restrictions
    }
}

export default function ConsentGate() {
    const { user, loading } = useAuth();
    const pathname = usePathname();
    const [needsConsent, setNeedsConsent] = useState(false);
    const [checked, setChecked] = useState(false);
    const [busy, setBusy] = useState(false);
    // Optional analytics opt-in (PostHog). Off by default; separate from the
    // Terms/Privacy acceptance so the consent is specific under DPDP.
    const [analytics, setAnalytics] = useState(false);

    useEffect(() => {
        let active = true;

        async function checkGate() {
            const siteOk = hasLocalSiteAcceptance();
            if (!siteOk) {
                if (active) {
                    setNeedsConsent(true);
                    setChecked(true);
                }
                return;
            }

            if (loading) return;

            if (!user) {
                if (active) {
                    setNeedsConsent(false);
                    setChecked(true);
                }
                return;
            }

            try {
                const ok = await hasCurrentConsent(user.uid);
                if (!active) return;
                if (!ok) {
                    // Visitor already accepted cookies/terms on this browser before logging in; sync cleanly.
                    await recordConsent(user.uid, 'existing-user');
                }
                if (active) {
                    setNeedsConsent(false);
                    setChecked(true);
                }
            } catch {
                if (active) {
                    setNeedsConsent(false);
                    setChecked(true);
                }
            }
        }

        void checkGate();

        return () => {
            active = false;
        };
    }, [user, loading]);

    const isReadingLegalDoc = LEGAL_READ_PATHS.some((p) => pathname?.startsWith(p));

    useEffect(() => {
        if (!needsConsent || isReadingLegalDoc) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [needsConsent, isReadingLegalDoc]);

    if (!checked || !needsConsent || isReadingLegalDoc) return null;

    const handleAccept = async () => {
        setBusy(true);
        try {
            saveLocalSiteAcceptance();
            if (user) {
                await recordConsent(user.uid, 'existing-user', analytics);
                applyAnalyticsCapture(user.uid, analytics);
            }
            setNeedsConsent(false);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div
            className={styles.overlay}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consent-gate-title"
        >
            <div className={styles.card}>
                <h2 id="consent-gate-title" className={styles.title}>
                    Cookies &amp; Terms
                </h2>
                <p className={styles.text}>
                    We use essential cookies and browser storage to run SwapSociety. Continue by accepting our{' '}
                    <Link href="/terms" className={styles.link}>
                        Terms
                    </Link>{' '}
                    &amp;{' '}
                    <Link href="/privacy" className={styles.link}>
                        Privacy
                    </Link>
                    .
                </p>

                {user && (
                    <label className={styles.checkRow}>
                        <input
                            type="checkbox"
                            checked={analytics}
                            onChange={(e) => setAnalytics(e.target.checked)}
                            disabled={busy}
                        />
                        <span>
                            Optional: share anonymous usage analytics to help improve
                            SwapSociety. No messages, descriptions or contact details are
                            collected. You can turn this off anytime from your profile.
                        </span>
                    </label>
                )}

                <button
                    type="button"
                    className={styles.accept}
                    onClick={handleAccept}
                    disabled={busy}
                >
                    {busy ? 'Saving…' : 'Accept'}
                </button>
            </div>
        </div>
    );
}
