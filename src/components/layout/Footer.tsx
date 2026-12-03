'use client';

import Link from 'next/link';
import Logo from '@/components/ui/Logo';
import styles from './Footer.module.css';

export default function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={`container ${styles.inner}`}>
                <div className={styles.grid}>
                    {/* Brand */}
                    <div className={styles.brand}>
                        <Link href="/" className={styles.logo}>
                            <Logo size={30} />
                            <span className={styles.logoText}>
                                SWAP<span className={styles.logoAccent}>society</span>
                            </span>
                        </Link>
                        <p className={styles.tagline}>
                            Peer-to-peer campus venue for Campus students. We do not verify identity, inspect items, hold
                            deposits, or process payments. Deals are arranged directly between users.
                        </p>
                        <p className={styles.venueNote}>
                            Swap Society is a venue. Deals are between users. We do not verify identity
                            or process payments.
                        </p>
                    </div>

                    {/* Marketplace */}
                    <div className={styles.column}>
                        <h4 className={styles.columnTitle}>Marketplace</h4>
                        <Link href="/explore" className={styles.footerLink}>Explore Marketplace</Link>
                        <Link href="/explore?section=black-market" className={styles.footerLink}>Black Market</Link>
                        <Link href="/explore?section=campus-essentials" className={styles.footerLink}>Campus Essentials</Link>
                        <Link href="/explore?itemType=perishable" className={styles.footerLink}>Food &amp; Perishables</Link>
                    </div>

                    {/* Account & Activity */}
                    <div className={styles.column}>
                        <h4 className={styles.columnTitle}>Account</h4>
                        <Link href="/auth/login" className={styles.footerLink}>Login</Link>
                        <Link href="/auth/signup" className={styles.footerLink}>Sign Up</Link>
                        <Link href="/listing/create" className={styles.footerLink}>Sell or Rent an Item</Link>
                        <Link href="/profile" className={styles.footerLink}>My Profile &amp; Data Rights</Link>
                    </div>

                    {/* Legal & Safety */}
                    <div className={styles.column}>
                        <h4 className={styles.columnTitle}>Legal &amp; Safety</h4>
                        <Link href="/terms" className={styles.footerLink}>Terms of Service</Link>
                        <Link href="/privacy" className={styles.footerLink}>Privacy Notice</Link>
                        <Link href="/auction-rules" className={styles.footerLink}>Auction Rules</Link>
                        <Link href="/grievance" className={styles.footerLink}>Grievance &amp; Takedown</Link>
                    </div>
                </div>

                {/* Bottom line */}
                <div className={styles.bottom}>
                    <p className={styles.copyright}>
                        © 2026 SwapSociety · Student-run venue only (India).{' '}
                        <Link href="/terms" className={styles.legalInline}>Terms</Link> ·{' '}
                        <Link href="/privacy" className={styles.legalInline}>Privacy</Link> ·{' '}
                        <Link href="/grievance" className={styles.legalInline}>Grievance</Link>
                    </p>
                    <nav className={styles.legal} aria-label="Legal">
                        <Link href="/terms" className={styles.legalLink}>Terms</Link>
                        <Link href="/privacy" className={styles.legalLink}>Privacy</Link>
                        <Link href="/auction-rules" className={styles.legalLink}>Auction rules</Link>
                        <Link href="/grievance" className={styles.legalLink}>Grievance</Link>
                    </nav>
                </div>
            </div>
        </footer>
    );
}
