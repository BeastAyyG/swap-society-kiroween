'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, ArrowRight, User, GraduationCap, Loader2 } from 'lucide-react';
import Logo from '@/components/ui/Logo';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { isEduInEmail, EDU_IN_ONLY_ERROR } from '@/lib/auth';
import { recordConsent } from '@/lib/consent';
import { applyAnalyticsCapture } from '@/lib/analytics';
import styles from '../login/page.module.css';

export default function SignupPage() {
    const [showPass, setShowPass] = useState(false);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [university, setUniversity] = useState('');
    const [password, setPassword] = useState('');
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [privacyConsent, setPrivacyConsent] = useState(false);
    // Optional analytics opt-in (PostHog). Off by default; separate from the
    // Terms/Privacy acceptance so the consent is specific under DPDP.
    const [analyticsConsent, setAnalyticsConsent] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const { user, loading, signUp, googleSignIn } = useAuth();
    const { showToast } = useToast();
    const router = useRouter();

    useEffect(() => {
        if (!loading && user && isEduInEmail(user.email ?? '')) {
            router.replace('/explore');
        }
    }, [loading, user, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!acceptedTerms || !privacyConsent) {
            showToast('Please accept the Terms and the Privacy Notice to continue.', 'error');
            return;
        }
        if (!isEduInEmail(email)) {
            showToast(EDU_IN_ONLY_ERROR, 'error');
            return;
        }
        if (password.length < 12) {
            showToast('Password must be at least 12 characters', 'warning');
            return;
        }
        // T2-F7-02: reject empty/whitespace-only passwords even at 12+ chars.
        if (
            password.trim().length === 0 ||
            !/[A-Z]/.test(password) ||
            !/[a-z]/.test(password) ||
            !/[0-9]/.test(password)
        ) {
            showToast(
                'Use at least 12 characters with a mix of letters, numbers, and symbols.',
                'warning'
            );
            return;
        }
        setSubmitting(true);
        try {
            const uid = await signUp(email, password, name, university);
            const persisted = await recordConsent(uid, 'password', analyticsConsent);
            applyAnalyticsCapture(uid, analyticsConsent);
            showToast(
                persisted
                    ? 'Account created! Check your inbox to verify your email.'
                    : 'Account created! Consent will be saved when the network recovers. Check your inbox to verify your email.',
                'success'
            );
            router.replace('/explore');
        } catch (err: unknown) {
            // Generic error message to avoid leaking account existence (E-7)
            const raw = err instanceof Error ? err.message : '';
            const msg = raw.includes('email-already-in-use')
                ? 'Could not create account. Please try a different email or log in.'
                : raw.includes('weak-password')
                ? 'Password is too weak. Use at least 12 characters with a mix of letters, numbers, and symbols.'
                : 'Sign up failed. Please try again.';
            showToast(msg, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleGoogle = async () => {
        if (!acceptedTerms || !privacyConsent) {
            showToast('Please accept the Terms and the Privacy Notice to continue.', 'error');
            return;
        }
        try {
            const uid = await googleSignIn();
            await recordConsent(uid, 'google', analyticsConsent);
            applyAnalyticsCapture(uid, analyticsConsent);
            showToast('Signed in with Google!', 'success');
            router.replace('/explore');
        } catch (err: unknown) {
            const msg =
                err instanceof Error ? err.message.replace('Firebase: ', '') : 'Google sign-in failed';
            showToast(msg, 'error');
        }
    };

    return (
        <div className={styles.page}>
            <div className={styles.glow} />

            <motion.div
                className={styles.card}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
            >
                <div className={styles.header}>
                    <Link href="/" className={styles.logo}>
                        <Logo size={32} /> <span>Swap<span className="gradient-text">Society</span></span>
                    </Link>
                    <h1 className={styles.title}>Join SwapSociety</h1>
                    <p className={styles.subtitle}>Create your account to start swapping</p>
                </div>

                <div className={styles.consentBox}>
                    <label className={styles.consentLabel}>
                        <input
                            type="checkbox"
                            checked={acceptedTerms}
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            disabled={submitting}
                            className={styles.consentInput}
                        />
                        <span>
                            I have read and accept the{' '}
                            <Link href="/terms" className={styles.consentLink} target="_blank">
                                Terms of Service
                            </Link>
                            .
                        </span>
                    </label>
                    <label className={styles.consentLabel}>
                        <input
                            type="checkbox"
                            checked={privacyConsent}
                            onChange={(e) => setPrivacyConsent(e.target.checked)}
                            disabled={submitting}
                            className={styles.consentInput}
                        />
                        <span>
                            I consent to the processing described in the{' '}
                            <Link href="/privacy" className={styles.consentLink} target="_blank">
                                Privacy Notice
                            </Link>
                            .
                        </span>
                    </label>
                    <label className={styles.consentLabel}>
                        <input
                            type="checkbox"
                            checked={analyticsConsent}
                            onChange={(e) => setAnalyticsConsent(e.target.checked)}
                            disabled={submitting}
                            className={styles.consentInput}
                        />
                        <span>
                            Optional: share anonymous usage analytics to help improve
                            SwapSociety. No messages, descriptions or contact details are
                            collected. You can turn this off anytime from your profile.
                        </span>
                    </label>
                </div>

                <p className={styles.venueNote}>
                    Swap Society is a venue. We do not verify identity, inspect items, or process
                    payments. Deals are between users.
                </p>

                {/* Google Sign In */}
                <button className={styles.googleBtn} onClick={handleGoogle} type="button">
                    <svg width="18" height="18" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    Continue with Google
                </button>

                <div className={styles.divider}>
                    <span>or</span>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.inputGroup}>
                        <User size={16} className={styles.inputIcon} />
                        <input
                            type="text"
                            placeholder="Full name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={styles.input}
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className={styles.inputGroup}>
                        <Mail size={16} className={styles.inputIcon} />
                        <input
                            type="email"
                            placeholder="College email (.edu.in)"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className={styles.input}
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className={styles.inputGroup}>
                        <GraduationCap size={16} className={styles.inputIcon} />
                        <input
                            type="text"
                            placeholder="University name"
                            value={university}
                            onChange={(e) => setUniversity(e.target.value)}
                            className={styles.input}
                            required
                            disabled={submitting}
                        />
                    </div>

                    <div className={styles.inputGroup}>
                        <Lock size={16} className={styles.inputIcon} />
                        <input
                            type={showPass ? 'text' : 'password'}
                            placeholder="Create password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className={styles.input}
                            required
                            disabled={submitting}
                        />
                        <button
                            type="button"
                            className={styles.togglePass}
                            onClick={() => setShowPass(!showPass)}
                        >
                            {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                    </div>

                    <button
                        type="submit"
                        className="btn btn-primary btn-full btn-lg"
                        disabled={submitting}
                    >
                        {submitting ? (
                            <Loader2 size={18} className="spin" />
                        ) : (
                            <>Create Account <ArrowRight size={18} /></>
                        )}
                    </button>
                </form>

                <p className={styles.footer}>
                    Already have an account?{' '}
                    <Link href="/auth/login" className={styles.link}>
                        Log in
                    </Link>
                </p>
            </motion.div>
        </div>
    );
}
