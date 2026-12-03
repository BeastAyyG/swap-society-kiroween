'use client';

import React from 'react';
import Image from 'next/image';
import styles from './Stickers.module.css';

interface StickerProps {
  className?: string;
  width?: number;
}

function widthStyle(width?: number) {
  return width ? { width } : undefined;
}

// 1. Peace Sign Sticker
export function PeaceSignSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.peaceSign} ${className}`} style={widthStyle(width)}>
      <Image
        src="/stickers/sticker-1.png"
        alt="Peace sign sticker"
        width={140}
        height={150}
        className={styles.stickerImg}
        priority
        unoptimized
      />
    </div>
  );
}

// 2. Googly Eyes Sticker
export function GooglyEyesSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.googlyEyes} ${className}`} style={widthStyle(width)}>
      <Image
        src="/stickers/sticker-2.png"
        alt="Googly eyes sticker"
        width={150}
        height={100}
        className={styles.stickerImg}
        priority
        unoptimized
      />
    </div>
  );
}

// 3. Neon Green Heart Sticker
export function NeonHeartSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.neonHeart} ${className}`} style={widthStyle(width)}>
      <Image
        src="/stickers/sticker-3.png"
        alt="Neon heart sticker"
        width={130}
        height={130}
        className={styles.stickerImg}
        priority
        unoptimized
      />
    </div>
  );
}

// 4. Pixel Sunglasses Sticker
export function PixelShadesSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.pixelShades} ${className}`} style={widthStyle(width)}>
      <Image
        src="/stickers/sticker-4.png"
        alt="Pixel shades sticker"
        width={140}
        height={155}
        className={styles.stickerImg}
        priority
        unoptimized
      />
    </div>
  );
}

// 5. Chunky Orange Downward Arrow Sticker
export function OrangeArrowSticker({ className = '', width = 60 }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.orangeArrow} ${className}`} style={widthStyle(width)}>
      <Image
        src="/stickers/sticker-5.png"
        alt="Down arrow sticker"
        width={60}
        height={80}
        className={styles.stickerImg}
        unoptimized
      />
    </div>
  );
}

const CREAM = '#F4EFE6';
const INK = '#111111';
const bodyFont = { fontFamily: 'var(--font-body)' };

// 6. Spinning Starburst Stamp
export function StarburstBadge({
  top = 'Campus',
  bottom = 'ONLY',
  size = 110,
  className = '',
}: {
  top?: string;
  bottom?: string;
  size?: number;
  className?: string;
}) {
  return (
    <div className={`${styles.starburstBadge} ${className}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className={styles.stickerSvg} aria-hidden="true">
        <polygon
          points="60,2 72.2,14.6 89,9.8 93.2,26.8 110.2,31 105.4,47.8 118,60 105.4,72.2 110.2,89 93.2,93.2 89,110.2 72.2,105.4 60,118 47.8,105.4 31,110.2 26.8,93.2 9.8,89 14.6,72.2 2,60 14.6,47.8 9.8,31 26.8,26.8 31,9.8 47.8,14.6"
          fill="#CDFF5D"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="60" r="38" fill={INK} />
        <text x="60" y="58" fill="#CDFF5D" fontSize="13" fontWeight="900" textAnchor="middle" style={bodyFont} letterSpacing="0.04em">
          {top}
        </text>
        <text x="60" y="73" fill="#FFFFFF" fontSize="8" fontWeight="800" textAnchor="middle" style={bodyFont} letterSpacing="0.12em">
          {bottom}
        </text>
      </svg>
    </div>
  );
}

// 7. Rupee Coin Sticker
export function RupeeCoinSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.svgSticker} ${className}`} style={widthStyle(width)}>
      <svg viewBox="0 0 120 120" className={styles.stickerSvg} aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill={CREAM} />
        <circle cx="60" cy="60" r="48" fill="#FF8559" stroke={INK} strokeWidth="3" />
        <circle cx="60" cy="60" r="39" fill="none" stroke={INK} strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" />
        <text x="60" y="82" fill={INK} fontSize="58" fontWeight="900" textAnchor="middle" style={bodyFont}>
          ₹
        </text>
      </svg>
    </div>
  );
}

// 8. Swap Arrows Sticker
export function SwapArrowsSticker({ className = '', width }: StickerProps) {
  return (
    <div className={`${styles.sticker} ${styles.svgSticker} ${className}`} style={widthStyle(width)}>
      <svg viewBox="0 0 120 120" className={styles.stickerSvg} aria-hidden="true">
        <circle cx="60" cy="60" r="56" fill={CREAM} />
        <circle cx="60" cy="60" r="50" fill="#C6F0FF" />
        <path d="M 28 60 A 32 32 0 0 1 92 60" fill="none" stroke={INK} strokeWidth="14" strokeLinecap="butt" />
        <path d="M 28 60 A 32 32 0 0 1 92 60" fill="none" stroke="#38BDF8" strokeWidth="8" strokeLinecap="butt" />
        <polygon points="83,57 103,57 93,79" fill="#38BDF8" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M 92 60 A 32 32 0 0 1 28 60" fill="none" stroke={INK} strokeWidth="14" strokeLinecap="butt" />
        <path d="M 92 60 A 32 32 0 0 1 28 60" fill="none" stroke="#CDFF5D" strokeWidth="8" strokeLinecap="butt" />
        <polygon points="37,63 17,63 27,41" fill="#CDFF5D" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <text x="60" y="64" fill={INK} fontSize="12" fontWeight="900" textAnchor="middle" style={bodyFont} letterSpacing="0.03em">
          SWAP
        </text>
      </svg>
    </div>
  );
}

// 9. Rent / Buy Tag Sticker
export function TagSticker({
  className = '',
  width,
  text = 'RENT · BUY',
}: StickerProps & { text?: string }) {
  return (
    <div className={`${styles.sticker} ${styles.svgSticker} ${className}`} style={widthStyle(width)}>
      <svg viewBox="0 0 170 100" className={styles.stickerSvg} aria-hidden="true">
        <path
          d="M 56 8 H 148 A 14 14 0 0 1 162 22 V 78 A 14 14 0 0 1 148 92 H 56 L 14 58 A 11 11 0 0 1 14 42 Z"
          fill={CREAM}
          stroke={CREAM}
          strokeWidth="10"
          strokeLinejoin="round"
        />
        <path
          d="M 56 8 H 148 A 14 14 0 0 1 162 22 V 78 A 14 14 0 0 1 148 92 H 56 L 14 58 A 11 11 0 0 1 14 42 Z"
          fill="#CDFF5D"
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="50" r="8" fill={CREAM} stroke={INK} strokeWidth="3" />
        <text x="108" y="56" fill={INK} fontSize="16" fontWeight="900" textAnchor="middle" style={bodyFont} letterSpacing="0.02em">
          {text}
        </text>
      </svg>
    </div>
  );
}

// 10. Campus Deals Badge (rounded rectangle stamp)
export function DealBadgeSticker({
  className = '',
  width,
  top = 'CAMPUS',
  bottom = 'DEALS',
}: StickerProps & { top?: string; bottom?: string }) {
  return (
    <div className={`${styles.sticker} ${styles.svgSticker} ${className}`} style={widthStyle(width)}>
      <svg viewBox="0 0 140 100" className={styles.stickerSvg} aria-hidden="true">
        <rect x="6" y="6" width="128" height="88" rx="22" fill={CREAM} />
        <rect x="12" y="12" width="116" height="76" rx="18" fill="#9773BD" stroke={INK} strokeWidth="3" />
        <rect x="21" y="21" width="98" height="58" rx="12" fill="none" stroke={CREAM} strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
        <text x="70" y="52" fill="#FFFFFF" fontSize="18" fontWeight="900" textAnchor="middle" style={bodyFont} letterSpacing="0.14em">
          {top}
        </text>
        <text x="70" y="72" fill="#FFFFFF" fontSize="18" fontWeight="900" textAnchor="middle" style={bodyFont} letterSpacing="0.14em">
          {bottom}
        </text>
      </svg>
    </div>
  );
}

// 11. Animated Pixel Cat GIF
export function PixelCatMascot({ size = 42 }: { size?: number }) {
  return (
    <div className={styles.pixelCat} style={{ width: size, height: size }}>
      <Image
        src="/stickers/pixel-cat.gif"
        alt="Pixel cat"
        width={size}
        height={size}
        className={styles.stickerImg}
        unoptimized
      />
    </div>
  );
}

// 12. Animated Pigeon Mascot GIF
export function PigeonMascot({ width = 130 }: { width?: number }) {
  return (
    <div className={styles.pigeonMascot} style={{ width }}>
      <Image
        src="/stickers/pigeon.gif"
        alt="Pigeon mascot"
        width={130}
        height={115}
        className={styles.stickerImg}
        unoptimized
      />
    </div>
  );
}

// 13. Footer Mascot Illustration Crew
export function MascotCrew({ className = '' }: { className?: string }) {
  return (
    <div className={`${styles.mascotCrew} ${className}`}>
      <Image
        src="/stickers/footer-illustration.png"
        alt="Mascot crew"
        width={420}
        height={120}
        className={styles.stickerImg}
        unoptimized
      />
    </div>
  );
}

// 14. Submit Shot Mascot Illustration
export function SubmitShotMascot({ width = 200 }: { width?: number }) {
  return (
    <div className={styles.submitMascot} style={{ width }}>
      <Image
        src="/stickers/submit-shot-illustration.png"
        alt="Submit shot mascot"
        width={200}
        height={130}
        className={styles.stickerImg}
        unoptimized
      />
    </div>
  );
}
