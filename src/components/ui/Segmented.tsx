'use client';

import { motion } from 'framer-motion';
import type { CSSProperties, ReactNode } from 'react';
import styles from './Segmented.module.css';

interface SegmentedOption<T extends string> {
    value: T;
    label: ReactNode;
}

interface SegmentedProps<T extends string> {
    options: SegmentedOption<T>[];
    value: T;
    onChange: (value: T) => void;
    ariaLabel: string;
    className?: string;
}

export default function Segmented<T extends string>({
    options,
    value,
    onChange,
    ariaLabel,
    className,
}: SegmentedProps<T>) {
    const activeIndex = Math.max(
        0,
        options.findIndex((o) => o.value === value)
    );

    return (
        <div
            className={`${styles.wrap} ${className ?? ''}`}
            style={{ '--seg-count': options.length } as CSSProperties}
            role="tablist"
            aria-label={ariaLabel}
        >
            <motion.span
                className={styles.indicator}
                animate={{ x: `${activeIndex * 100}%` }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            />
            {options.map((opt) => {
                const active = opt.value === value;
                return (
                    <button
                        key={opt.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onChange(opt.value)}
                        className={`${styles.btn} ${active ? styles.btnActive : ''}`}
                    >
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}
