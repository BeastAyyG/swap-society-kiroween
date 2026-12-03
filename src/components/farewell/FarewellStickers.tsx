'use client';

import React from 'react';
import styles from '@/components/ui/Stickers.module.css';

interface StickerProps {
  className?: string;
  width?: number;
}

const CREAM = '#F4EFE6';
const INK = '#111111';
const bodyFont = { fontFamily: 'var(--font-body)' };

function widthStyle(width?: number) {
  return width ? { width } : undefined;
}

/**
 * Die-cut Broken Heart Sticker (replaces broken-heart emoji).
 */
export function BrokenHeartSticker({ className = '', width }: StickerProps) {
  const leftHalf =
    'M 62 104 C 32 84 14 62 14 40 C 14 23 27 12 42 12 C 51 12 58 17 62 24 L 55 41 L 67 57 L 56 76 Z';
  const rightHalf =
    'M 66 104 L 62 76 L 73 57 L 61 41 L 68 24 C 72 17 79 12 88 12 C 103 12 116 23 116 40 C 116 62 98 84 66 104 Z';

  return (
    <div
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 130 118" className={styles.stickerSvg} aria-hidden="true">
        {/* Die-cut cream sticker backing */}
        <g transform="translate(-3, 0)">
          <path d={leftHalf} fill={CREAM} stroke={CREAM} strokeWidth="14" strokeLinejoin="round" />
        </g>
        <g transform="translate(3, 1)">
          <path d={rightHalf} fill={CREAM} stroke={CREAM} strokeWidth="14" strokeLinejoin="round" />
        </g>

        {/* Left fractured half */}
        <g transform="translate(-3, 0) rotate(-3 42 58)">
          <path d={leftHalf} fill="#FF7B6B" stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
          <path
            d="M 27 36 C 27 28 33 23 40 23"
            fill="none"
            stroke="#FFF4EE"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>

        {/* Right fractured half */}
        <g transform="translate(3, 1) rotate(3 88 58)">
          <path d={rightHalf} fill="#FF9876" stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
          {/* Tiny stitch patch */}
          <rect
            x="83"
            y="42"
            width="16"
            height="8"
            rx="4"
            transform="rotate(-18 91 46)"
            fill={CREAM}
            stroke={INK}
            strokeWidth="2.2"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * Die-cut Pleading / Emotional Eyes Sticker (replaces pleading-face emoji).
 */
export function PleadingEyesSticker({ className = '', width }: StickerProps) {
  return (
    <div
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 124 124" className={styles.stickerSvg} aria-hidden="true">
        <circle cx="62" cy="62" r="56" fill={CREAM} />
        <circle cx="62" cy="62" r="48" fill="#FFE08A" stroke={INK} strokeWidth="3.2" />

        {/* Soft worried brows */}
        <path
          d="M 33 41 Q 41 35 49 38"
          fill="none"
          stroke={INK}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M 91 41 Q 83 35 75 38"
          fill="none"
          stroke={INK}
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Rosy cheeks */}
        <ellipse cx="33" cy="68" rx="8" ry="5" fill="#FF8559" opacity="0.55" />
        <ellipse cx="91" cy="68" rx="8" ry="5" fill="#FF8559" opacity="0.55" />

        {/* Shimmering eyes */}
        <circle cx="44" cy="56" r="10.5" fill={INK} />
        <circle cx="41" cy="52" r="4" fill="#FFFFFF" />
        <circle cx="48" cy="59" r="2.2" fill="#C6F0FF" />

        <circle cx="80" cy="56" r="10.5" fill={INK} />
        <circle cx="77" cy="52" r="4" fill="#FFFFFF" />
        <circle cx="84" cy="59" r="2.2" fill="#C6F0FF" />

        {/* Tiny glistening tear */}
        <path
          d="M 88 65 C 92 70 93 75 88 77 C 84 77 84 71 88 65 Z"
          fill="#7DD3FC"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Gentle trembling mouth */}
        <path
          d="M 52 80 Q 62 74 72 80"
          fill="none"
          stroke={INK}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Die-cut Melancholy / Sad Face Sticker (replaces pensive/sad-face emoji).
 */
export function MelancholyFaceSticker({ className = '', width }: StickerProps) {
  return (
    <div
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 124 124" className={styles.stickerSvg} aria-hidden="true">
        <circle cx="62" cy="62" r="56" fill={CREAM} />
        <circle cx="62" cy="62" r="48" fill="#D9CEEE" stroke={INK} strokeWidth="3.2" />

        {/* Soft brows */}
        <path
          d="M 32 45 Q 40 40 48 43"
          fill="none"
          stroke={INK}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M 92 45 Q 84 40 76 43"
          fill="none"
          stroke={INK}
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Closed downcast eyes */}
        <path
          d="M 34 57 Q 42 64 50 57"
          fill="none"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 74 57 Q 82 64 90 57"
          fill="none"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Dusk blush */}
        <ellipse cx="34" cy="69" rx="7.5" ry="4.5" fill="#9773BD" opacity="0.35" />
        <ellipse cx="90" cy="69" rx="7.5" ry="4.5" fill="#9773BD" opacity="0.35" />

        {/* Quiet bittersweet line */}
        <path
          d="M 52 80 Q 62 75 72 80"
          fill="none"
          stroke={INK}
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Die-cut Wilted Rose Sticker (replaces wilted-flower emoji).
 */
export function WiltedRoseSticker({ className = '', width }: StickerProps) {
  return (
    <div
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 124 134" className={styles.stickerSvg} aria-hidden="true">
        {/* Cream die-cut backing */}
        <path
          d="M 48 118 C 48 92 54 64 68 46 C 76 36 86 38 90 48 C 94 58 84 72 72 74"
          fill="none"
          stroke={CREAM}
          strokeWidth="24"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="80" cy="54" r="28" fill={CREAM} />
        <ellipse cx="44" cy="84" rx="20" ry="13" transform="rotate(-24 44 84)" fill={CREAM} />
        <ellipse cx="90" cy="108" rx="14" ry="9" transform="rotate(14 90 108)" fill={CREAM} />

        {/* Curved stem */}
        <path
          d="M 52 114 C 50 86 52 54 66 38 C 74 28 84 32 82 44"
          fill="none"
          stroke={INK}
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M 52 114 C 50 86 52 54 66 38 C 74 28 84 32 82 44"
          fill="none"
          stroke="#6AA84F"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Drooping sage/lime leaf */}
        <path
          d="M 51 84 C 36 78 28 84 30 94 C 40 96 48 92 51 84 Z"
          fill="#B5E853"
          stroke={INK}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Drooping rose bloom */}
        <g transform="translate(80, 52) rotate(28)">
          <path
            d="M -18 -8 C -20 12 -8 24 4 24 C 16 24 22 10 18 -8 C 12 -18 -12 -18 -18 -8 Z"
            fill="#E06458"
            stroke={INK}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M -10 -4 C -8 8 0 14 8 10 C 12 6 10 -4 2 -8 C -4 -10 -10 -8 -10 -4 Z"
            fill="#FF8559"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Calyx */}
          <path
            d="M -10 -12 L 0 -22 L 10 -12 Z"
            fill="#6AA84F"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Fallen petal */}
        <path
          d="M 80 108 C 85 101 97 103 99 110 C 94 116 83 115 80 108 Z"
          fill="#FF8559"
          stroke={INK}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * Die-cut Warm Heart Sticker (replaces heart emoji in sign-off).
 */
export function WarmHeartSticker({ className = '', width = 44 }: StickerProps) {
  const heartPath =
    'M 52 90 C 26 73 12 55 12 37 C 12 23 23 13 36 13 C 44 13 49 18 52 24 C 55 18 60 13 68 13 C 81 13 92 23 92 37 C 92 55 78 73 52 90 Z';

  return (
    <span
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 104 102" className={styles.stickerSvg} aria-hidden="true">
        <path d={heartPath} fill={CREAM} stroke={CREAM} strokeWidth="14" strokeLinejoin="round" />
        <path d={heartPath} fill="#FF7058" stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
        <path
          d="M 24 35 C 24 27 30 22 37 22"
          fill="none"
          stroke="#FFF4EE"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/**
 * Die-cut Music Note Sticker (replaces music note emoji).
 */
export function MusicNoteSticker({ className = '', width = 26 }: StickerProps) {
  return (
    <span
      className={`${styles.sticker} ${styles.svgSticker} ${className}`}
      style={widthStyle(width)}
    >
      <svg viewBox="0 0 64 64" className={styles.stickerSvg} aria-hidden="true">
        <circle cx="32" cy="32" r="29" fill={CREAM} />
        <circle cx="32" cy="32" r="24" fill="#CDFF5D" stroke={INK} strokeWidth="2.8" />
        <path
          d="M 27 40 V 21 L 43 18 V 36"
          fill="none"
          stroke={INK}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23" cy="41" r="4.5" fill={INK} />
        <circle cx="39" cy="37" r="4.5" fill={INK} />
      </svg>
    </span>
  );
}

/**
 * Rotating Farewell Stamp Badge (mirrors SwapSociety's StarburstBadge).
 */
export function FarewellStampBadge({
  top = 'SWAP SOCIETY',
  bottom = 'THANK YOU',
  size = 92,
  className = '',
}: {
  top?: string;
  bottom?: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={`${styles.starburstBadge} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 120 120" className={styles.stickerSvg} aria-hidden="true">
        <polygon
          points="60,2 72.2,14.6 89,9.8 93.2,26.8 110.2,31 105.4,47.8 118,60 105.4,72.2 110.2,89 93.2,93.2 89,110.2 72.2,105.4 60,118 47.8,105.4 31,110.2 26.8,93.2 9.8,89 14.6,72.2 2,60 14.6,47.8 9.8,31 26.8,26.8 31,9.8 47.8,14.6"
          fill="#FF8559"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="60" r="39" fill={INK} />
        <text
          x="60"
          y="57"
          fill="#F4EFE6"
          fontSize="9.5"
          fontWeight="900"
          textAnchor="middle"
          style={bodyFont}
          letterSpacing="0.06em"
        >
          {top}
        </text>
        <text
          x="60"
          y="72"
          fill="#CDFF5D"
          fontSize="8.5"
          fontWeight="800"
          textAnchor="middle"
          style={bodyFont}
          letterSpacing="0.1em"
        >
          {bottom}
        </text>
      </svg>
    </div>
  );
}
