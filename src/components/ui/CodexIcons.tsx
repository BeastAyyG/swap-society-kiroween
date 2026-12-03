'use client';

import React from 'react';
import styles from './CodexIcons.module.css';

export interface CodexIconProps {
    size?: number;
    className?: string;
    active?: boolean;
}

function getSvgProps(
    size: number,
    className?: string,
    active?: boolean
): React.SVGProps<SVGSVGElement> & { 'data-active'?: 'true' } {
    return {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        'data-active': active ? 'true' : undefined,
        className: `${styles.codexSvg} ${className ?? ''}`.trim(),
    };
}

export function CodexHeartIcon({ size = 20, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path
                className={styles.heartOuter}
                d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
            />
            <path
                className={styles.heartCore}
                d="M12 16.6l-3.4-3.4a2.2 2.2 0 0 1 3.1-3.1l.3.3.3-.3a2.2 2.2 0 0 1 3.1 3.1L12 16.6Z"
                fill="currentColor"
                stroke="none"
            />
        </svg>
    );
}

export function CodexMessageIcon({ size = 20, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path
                className={styles.msgBubble}
                d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
            />
            <circle className={styles.msgDot1} cx="8.5" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle className={styles.msgDot2} cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle className={styles.msgDot3} cx="15.5" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
    );
}

export function CodexBagIcon({ size = 20, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path
                className={styles.bagHandle}
                d="M16 10a4 4 0 0 1-8 0"
            />
            <g className={styles.bagBody}>
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
            </g>
        </svg>
    );
}

export function CodexThemeIcon({
    size = 20,
    isDark,
    className,
}: CodexIconProps & { isDark: boolean }) {
    if (isDark) {
        return (
            <svg {...getSvgProps(size, className)}>
                <circle className={styles.sunCore} cx="12" cy="12" r="4" />
                <g className={styles.sunRays}>
                    <path d="M12 2v2" />
                    <path d="M12 20v2" />
                    <path d="m4.93 4.93 1.41 1.41" />
                    <path d="m17.66 17.66 1.41 1.41" />
                    <path d="M2 12h2" />
                    <path d="M20 12h2" />
                    <path d="m6.34 17.66-1.41 1.41" />
                    <path d="m19.07 4.93-1.41 1.41" />
                </g>
            </svg>
        );
    }

    return (
        <svg {...getSvgProps(size, className)}>
            <path
                className={styles.moonCrescent}
                d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"
            />
            <path
                className={styles.moonStar}
                d="M18 4v3M16.5 5.5h3"
                strokeWidth="1.75"
            />
        </svg>
    );
}

export function CodexLayersIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path
                className={styles.layerTop}
                d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"
            />
            <path
                className={styles.layerMid}
                d="m2 12 8.58 3.91a2 2 0 0 0 1.66 0L21 12"
            />
            <path
                className={styles.layerBot}
                d="m2 17 8.58 3.91a2 2 0 0 0 1.66 0L21 17"
            />
        </svg>
    );
}

export function CodexLaptopIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <rect x="4" y="5" width="16" height="11" rx="2" />
            <path d="M2 19h20" />
            <line className={styles.codeLine1} x1="8" y1="9" x2="14" y2="9" />
            <line className={styles.codeLine2} x1="8" y1="12" x2="12" y2="12" />
        </svg>
    );
}

export function CodexBikeIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <circle cx="5.5" cy="17.5" r="3.5" />
            <circle cx="18.5" cy="17.5" r="3.5" />
            <g className={styles.wheelSpokesLeft}>
                <path d="M5.5 14.8v5.4M2.8 17.5h5.4" strokeWidth="1.25" />
            </g>
            <g className={styles.wheelSpokesRight}>
                <path d="M18.5 14.8v5.4M15.8 17.5h5.4" strokeWidth="1.25" />
            </g>
            <path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm-3 11.5V14l-3-3 4-3 2 3h2" />
        </svg>
    );
}

export function CodexBookIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path d="M2 6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4a2 2 0 0 1-2-2V6Z" />
            <path d="M22 6a2 2 0 0 0-2-2h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6a2 2 0 0 0 2-2V6Z" />
            <path
                className={styles.bookPage}
                d="M12 6.5c2.2-1 4.8-1 7-.2v10.5c-2.2-.8-4.8-.8-7 .2"
                strokeWidth="1.75"
            />
        </svg>
    );
}

export function CodexFurnitureIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path className={styles.chairBack} d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3" />
            <path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H7v-2a2 2 0 0 0-4 0Z" />
            <path className={styles.chairSeat} d="M7 13h10" />
            <path d="M5 18v2" />
            <path d="M19 18v2" />
        </svg>
    );
}

export function CodexHeadphonesIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
            <line className={styles.eqBar1} x1="10" y1="15" x2="10" y2="18" strokeWidth="1.75" />
            <line className={styles.eqBar2} x1="12" y1="13.5" x2="12" y2="18.5" strokeWidth="1.75" />
            <line className={styles.eqBar3} x1="14" y1="15.5" x2="14" y2="18" strokeWidth="1.75" />
        </svg>
    );
}

export function CodexBackpackIcon({ size = 15, className, active }: CodexIconProps) {
    return (
        <svg {...getSvgProps(size, className, active)}>
            <path className={styles.packHandle} d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
            <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
            <path d="M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5" />
            <path className={styles.packZip} d="M9 10h6" />
        </svg>
    );
}
