'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';

const EXEMPT_PREFIXES = [
    '/profile',
    '/auth',
    '/privacy',
    '/terms',
    '/grievance',
    '/auction-rules',
];

export default function MandatoryProfileGate({ children }: { children: React.ReactNode }) {
    const { user, profile, loading } = useAuth();
    const pathname = usePathname();
    const router = useRouter();

    const isExempt = EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    const hasHostel = Boolean(profile?.hostel?.trim());
    const hasRoom = Boolean(profile?.roomNumber?.trim());
    const isProfileComplete = hasHostel && hasRoom;

    useEffect(() => {
        if (loading || !user || isExempt) return;

        if (!isProfileComplete) {
            router.replace('/profile?mandatory=1');
        }
    }, [user, isProfileComplete, isExempt, loading, router]);

    // If logged in, profile loaded, but incomplete, gate all non-exempt pages
    if (!loading && user && !isExempt && !isProfileComplete) {
        return (
            <div
                style={{
                    minHeight: '70vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px',
                    textAlign: 'center',
                }}
            >
                <div
                    style={{
                        maxWidth: '440px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '16px',
                        padding: '28px 24px',
                        boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
                    }}
                >
                    <div style={{ fontSize: '2rem', marginBottom: '12px' }}>🏫</div>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '8px' }}>
                        Hostel &amp; Room Number Required
                    </h2>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '20px', lineHeight: 1.5 }}>
                        To keep campus trading safe and coordinate pickups, entering your hostel name and room number is mandatory for all students.
                    </p>
                    <button
                        type="button"
                        onClick={() => router.push('/profile?mandatory=1')}
                        className="btn btn-primary"
                        style={{ width: '100%', justifyContent: 'center' }}
                    >
                        Complete Profile Now
                    </button>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
