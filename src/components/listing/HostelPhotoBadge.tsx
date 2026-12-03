'use client';

import { MapPin } from 'lucide-react';
import styles from './HostelPhotoBadge.module.css';

interface HostelPhotoBadgeProps {
    hostel?: string | null;
    variant?: 'card' | 'detail' | 'thumb';
    className?: string;
}

/**
 * Minimal frosted pill stamped over a product photo to show the seller's hostel.
 */
export default function HostelPhotoBadge({
    hostel,
    variant = 'card',
    className,
}: HostelPhotoBadgeProps) {
    const label = hostel?.trim();
    if (!label) return null;

    const iconSize = variant === 'detail' ? 12 : variant === 'thumb' ? 9 : 11;

    return (
        <span
            className={`${styles.badge} ${styles[variant]} ${className ?? ''}`.trim()}
            title={`Hostel: ${label}`}
        >
            <MapPin size={iconSize} className={styles.icon} aria-hidden="true" />
            <span className={styles.label}>{label}</span>
        </span>
    );
}
