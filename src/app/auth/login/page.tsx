'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, ArrowRight, Loader2, AlertCircle } from 'lucide-react';
import Logo from '@/components/ui/Logo';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import { isEduInEmail } from '@/lib/auth';
import styles from './page.module.css';

function formatAuthError(err: unknown, fallback: string): string {
    if (!(err instanceof Error)) return fallback;
    const msg = err.message;
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        return 'Invalid email or password. Please check and try again.';
    }
    if (msg.includes('user-not-found')) {
        // Merge with invalid-credential to prevent email enumeration (M-12)
        return 'Invalid email or password. Please check and try again.';
    }
    // F3: logIn refuses a password login with an unverified mailbox
    // (EMAIL_NOT_VERIFIED in the rejection message).
    if (msg.includes('EMAIL_NOT_VERIFIED')) {
        return 'Please verify your campus email before logging in. Check your inbox for the verification link, or reset your password below to receive a new email.';
    }
    if (msg.includes('too-many-requests')) {
        return 'Too many failed attempts. Please wait a moment and try again.';
    }
    if (msg.includes('popup-closed-by-user')) {
        return 'Google sign-in popup was closed before completing.';
    }
    return msg.replace('Firebase: ', '');
}

export default function LoginPage() {
    const [showPass, setShowPass] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const { user, loading, logIn, googleSignIn } = useAuth();
    const { showToast } = useToast();
    const router = useRouter();

    useEffect(() => {
        if (!loading && user && isEduInEmail(user.email ?? '')) {
            router.replace('/explore');
        }
    }, [loading, user, router]);

    const isBusy = submitting || googleLoading;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        setSubmitting(true);
        try {
            await logIn(email.trim(), password);
            showToast('Welcome back!', 'success');
            router.replace('/explore');
        } catch (err: unknown) {
            const msg = formatAuthError(err, 'Login failed');
            setErrorMsg(msg);
            showToast(msg, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleGoogle = async () => {
        setErrorMsg('');
        setGoogleLoading(true);
        try {
            await googleSignIn();
            showToast('Signed in with Google!', 'success');
            router.replace('/explore');
        } catch (err: unknown) {
            const msg = formatAuthError(err, 'Google sign-in failed');
            setErrorMsg(msg);
            showToast(msg, 'error');
        } finally {
            setGoogleLoading(false);
        }
    };

    return (
        <div className={styles.page}>
            <motion.div
                className={styles.card}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
            >
                <div className={styles.header}>
                    <Link href="/" className={styles.logo}>
                        <Logo size={30} />
                        <span>SwapSociety</span>
                    </Link>
                    <h1 className={styles.title}>Log in to your account</h1>
                    <p className={styles.subtitle}>Buy, sell &amp; rent items directly with students on campus</p>
                </div>

                {errorMsg && (
                    <div className={styles.errorBanner} role="alert">
                        <AlertCircle size={16} style={{ flexShrink: 0 }} />
                        <span>{errorMsg}</span>
                    </div>
                )}

                <button
                    className={styles.googleBtn}
                    onClick={handleGoogle}
                    type="button"
                    disabled={isBusy}
                >
                    {googleLoading ? (
                        <Loader2 size={18} className="spin" />
                    ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                                fill="#4285F4"
                            />
                            <path
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                fill="#34A853"
                            />
                            <path
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                fill="#FBBC05"
                            />
                            <path
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                fill="#EA4335"
                            />
                        </svg>
                    )}
                    <span>Continue with Google</span>
                </button>

                <div className={styles.divider}>
                    <span>or use email</span>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div>
                        <label htmlFor="login-email" className={styles.fieldLabel}>
                            University Email
                        </label>
                        <div className={styles.inputGroup}>
                            <Mail size={16} className={styles.inputIcon} />
                            <input
                                id="login-email"
                                type="email"
                                autoComplete="email"
                                placeholder="name@yourcollege.edu.in"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className={styles.input}
                                required
                                disabled={isBusy}
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="login-password" className={styles.fieldLabel}>
                            Password
                        </label>
                        <div className={styles.inputGroup}>
                            <Lock size={16} className={styles.inputIcon} />
                            <input
                                id="login-password"
                                type={showPass ? 'text' : 'password'}
                                autoComplete="current-password"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className={styles.input}
                                required
                                disabled={isBusy}
                            />
                            <button
                                type="button"
                                className={styles.togglePass}
                                onClick={() => setShowPass(!showPass)}
                                aria-label={showPass ? 'Hide password' : 'Show password'}
                            >
                                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                    </div>

                    <button
                        type="submit"
                        className={styles.submitBtn}
                        disabled={isBusy}
                    >
                        {submitting ? (
                            <Loader2 size={18} className="spin" />
                        ) : (
                            <>
                                <span>Log In</span>
                                <ArrowRight size={18} />
                            </>
                        )}
                    </button>
                </form>

                <p className={styles.footer}>
                    Don&apos;t have an account?{' '}
                    <Link href="/auth/signup" className={styles.link}>
                        Create account
                    </Link>
                </p>

                <p className={styles.footer}>
                    <Link href="/auth/reset-password" className={styles.link}>
                        Forgot password?
                    </Link>
                </p>
            </motion.div>
        </div>
    );
}
