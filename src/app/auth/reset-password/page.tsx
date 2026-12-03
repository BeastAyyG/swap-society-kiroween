'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Mail, ArrowRight, Loader2, AlertCircle, CheckCircle } from 'lucide-react';
import Logo from '@/components/ui/Logo';
import { sendPasswordReset, isEduInEmail, EDU_IN_ONLY_ERROR } from '@/lib/auth';
import styles from '../login/page.module.css';

// F3: password-reset route. Unverified mailbox owners (and anyone locked out)
// recover access here — sendPasswordResetEmail delivers a signed reset link,
// which also re-delivers mailbox proof for accounts that never verified.
export default function ResetPasswordPage() {
    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [sent, setSent] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        if (!isEduInEmail(email.trim())) {
            setErrorMsg(EDU_IN_ONLY_ERROR);
            return;
        }
        setSubmitting(true);
        try {
            await sendPasswordReset(email.trim());
            setSent(true);
        } catch (err: unknown) {
            const raw = err instanceof Error ? err.message : '';
            if (raw.includes('user-not-found')) {
                // Non-enumerating: pretend success so the form cannot be used
                // to discover which campus emails have accounts.
                setSent(true);
            } else if (raw.includes('too-many-requests')) {
                setErrorMsg('Too many requests. Please wait a moment and try again.');
            } else {
                setErrorMsg('Could not send the reset email. Please try again.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className={styles.page}>
            <div className={styles.glow} />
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
                    <h1 className={styles.title}>Reset your password</h1>
                    <p className={styles.subtitle}>
                        We&apos;ll email a reset link to your college address
                    </p>
                </div>

                {sent ? (
                    <div className={styles.errorBanner} role="status">
                        <CheckCircle size={16} style={{ flexShrink: 0 }} />
                        <span>
                            If that email has an account, a reset link is on its way. Check your
                            inbox (and spam) — the link also serves as email verification.
                        </span>
                    </div>
                ) : (
                    <>
                        {errorMsg && (
                            <div className={styles.errorBanner} role="alert">
                                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className={styles.form}>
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

                            <button
                                type="submit"
                                className="btn btn-primary btn-full btn-lg"
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <Loader2 size={18} className="spin" />
                                ) : (
                                    <>Send reset link <ArrowRight size={18} /></>
                                )}
                            </button>
                        </form>
                    </>
                )}

                <p className={styles.footer}>
                    Remembered it?{' '}
                    <Link href="/auth/login" className={styles.link}>
                        Back to login
                    </Link>
                </p>
            </motion.div>
        </div>
    );
}
