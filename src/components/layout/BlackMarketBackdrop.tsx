'use client';

import { useEffect, useRef } from 'react';
import { useTheme } from '@/components/providers/ThemeProvider';
import styles from './BlackMarketBackdrop.module.css';

export default function BlackMarketBackdrop() {
    const { blackMarketMode, mounted } = useTheme();
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (!mounted || !blackMarketMode) return;
        const video = videoRef.current;
        if (!video) return;

        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion) {
            video.pause();
            return;
        }

        video.muted = true;
        void video.play().catch(() => {});
    }, [mounted, blackMarketMode]);

    if (!mounted || !blackMarketMode) return null;

    return (
        <div className={styles.backdrop} aria-hidden="true">
            <video
                ref={videoRef}
                className={styles.video}
                src="/black-market/light-motion.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
            />
            <div className={styles.vignette} />
        </div>
    );
}
