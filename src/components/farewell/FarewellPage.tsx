'use client';

import React, { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import Logo from '@/components/ui/Logo';
import { useTheme } from '@/components/providers/ThemeProvider';
import FarewellMusicPlayer, { type FarewellMusicHandle } from './FarewellMusicPlayer';
import {
  BrokenHeartSticker,
  FarewellStampBadge,
  MelancholyFaceSticker,
  MusicNoteSticker,
  PleadingEyesSticker,
  WarmHeartSticker,
  WiltedRoseSticker,
} from './FarewellStickers';
import styles from './FarewellPage.module.css';

interface FarewellPageProps {
  nonce?: string;
}

const AMBIENT_PARTICLES = [
  { left: '8%', top: '18%', size: 6, delay: '0s', duration: '14s', tone: 'coral' },
  { left: '16%', top: '68%', size: 5, delay: '2.5s', duration: '16s', tone: 'lavender' },
  { left: '24%', top: '34%', size: 4, delay: '1.2s', duration: '13s', tone: 'lime' },
  { left: '34%', top: '82%', size: 6, delay: '3.6s', duration: '18s', tone: 'coral' },
  { left: '48%', top: '14%', size: 5, delay: '0.8s', duration: '15s', tone: 'lavender' },
  { left: '62%', top: '76%', size: 5, delay: '4.1s', duration: '17s', tone: 'coral' },
  { left: '74%', top: '26%', size: 6, delay: '1.9s', duration: '14s', tone: 'lime' },
  { left: '83%', top: '62%', size: 4, delay: '0.4s', duration: '16s', tone: 'lavender' },
  { left: '91%', top: '38%', size: 6, delay: '3.1s', duration: '15s', tone: 'coral' },
  { left: '12%', top: '88%', size: 4, delay: '5.0s', duration: '19s', tone: 'lime' },
  { left: '55%', top: '90%', size: 5, delay: '2.2s', duration: '16s', tone: 'coral' },
  { left: '88%', top: '84%', size: 5, delay: '4.6s', duration: '17s', tone: 'lavender' },
] as const;

export default function FarewellPage({ nonce }: FarewellPageProps) {
  const { theme, toggleTheme, mounted } = useTheme();
  const musicRef = useRef<FarewellMusicHandle>(null);
  const [musicStatus, setMusicStatus] = useState({
    isPlaying: false,
    isMuted: false,
    needsInteraction: true,
  });

  const handleStatusChange = useCallback(
    (status: { isPlaying: boolean; isMuted: boolean; needsInteraction: boolean }) => {
      setMusicStatus(status);
    },
    []
  );

  const handleStartMusicFromCard = () => {
    musicRef.current?.playWithSound();
  };

  return (
    <div className={styles.page}>
      {/* Soft cinematic ambient background */}
      <div className={styles.ambientLayer} aria-hidden="true">
        <div className={`${styles.glowOrb} ${styles.glowTopLeft}`} />
        <div className={`${styles.glowOrb} ${styles.glowBottomRight}`} />
        <div className={`${styles.glowOrb} ${styles.glowCenter}`} />
        <div className={styles.particles}>
          {AMBIENT_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className={`${styles.particle} ${styles[`particle_${p.tone}`]}`}
              style={{
                left: p.left,
                top: p.top,
                width: p.size,
                height: p.size,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </div>
      </div>

      {/* Minimal SwapSociety header */}
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <div className={styles.brand}>
            <Logo size={28} />
            <span className={styles.brandName}>SwapSociety</span>
          </div>

          <div className={styles.headerActions}>
            <span className={styles.statusPill}>
              <span className={styles.statusDot} aria-hidden="true" />
              Farewell Letter
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className={styles.themeBtn}
              aria-label="Toggle color theme"
              title={mounted && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {mounted && theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Farewell Experience */}
      <main className={styles.main}>
        <div className={`container ${styles.content}`}>
          {/* Top-right rotating SwapSociety stamp */}
          <motion.div
            className={styles.stampWrap}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.25 }}
          >
            <FarewellStampBadge top="SWAP SOCIETY" bottom="THANK YOU" size={88} />
          </motion.div>

          {/* Script Eyebrow */}
          <motion.p
            className={styles.eyebrow}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            until our paths cross again
          </motion.p>

          {/* Headline framed by bespoke die-cut stickers */}
          <div className={styles.titleStage}>
            <motion.div
              className={`${styles.floatSticker} ${styles.stickerBrokenHeart}`}
              initial={{ opacity: 0, scale: 0.5, rotate: -22 }}
              animate={{ opacity: 1, scale: 1, rotate: -12 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 170, damping: 16 }}
            >
              <BrokenHeartSticker />
            </motion.div>

            <motion.div
              className={`${styles.floatSticker} ${styles.stickerWiltedRose}`}
              initial={{ opacity: 0, scale: 0.5, rotate: 24 }}
              animate={{ opacity: 1, scale: 1, rotate: 12 }}
              transition={{ delay: 0.3, type: 'spring', stiffness: 170, damping: 16 }}
            >
              <WiltedRoseSticker />
            </motion.div>

            <motion.h1
              className={styles.heroTitle}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08 }}
            >
              Some Goodbyes
              <br />
              Are Never Easy...
            </motion.h1>

            <motion.div
              className={`${styles.floatSticker} ${styles.stickerPleading}`}
              initial={{ opacity: 0, scale: 0.5, rotate: -18 }}
              animate={{ opacity: 1, scale: 1, rotate: -9 }}
              transition={{ delay: 0.38, type: 'spring', stiffness: 170, damping: 16 }}
            >
              <PleadingEyesSticker />
            </motion.div>

            <motion.div
              className={`${styles.floatSticker} ${styles.stickerMelancholy}`}
              initial={{ opacity: 0, scale: 0.5, rotate: 18 }}
              animate={{ opacity: 1, scale: 1, rotate: 9 }}
              transition={{ delay: 0.45, type: 'spring', stiffness: 170, damping: 16 }}
            >
              <MelancholyFaceSticker />
            </motion.div>
          </div>

          {/* Mobile/compact sticker strip so stickers always shine on narrow screens */}
          <motion.div
            className={styles.mobileStickerRow}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.25 }}
          >
            <BrokenHeartSticker width={58} />
            <PleadingEyesSticker width={56} />
            <MelancholyFaceSticker width={56} />
            <WiltedRoseSticker width={56} />
          </motion.div>

          {/* Secondary Heading */}
          <motion.h2
            className={styles.subHeading}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.2 }}
          >
            Every beautiful journey eventually comes to an end.
          </motion.h2>

          {/* Editorial Farewell Letter Card */}
          <motion.article
            className={styles.letterCard}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.3 }}
          >
            <div className={styles.letterBody}>
              <p>With a heavy heart, we want to share something we never wanted to say.</p>

              <p>
                Unfortunately, due to certain university guidelines and restrictions, we are no
                longer able to continue providing our services.
              </p>

              <p>
                What started as an idea gradually became something much bigger. It became a project
                filled with creativity, dedication, countless hours of hard work, and the support
                of people who believed in us.
              </p>

              <p>
                We built this with the hope of making a difference. Every visit, every interaction,
                every bit of appreciation meant more to us than you could imagine.
              </p>

              <p>
                We genuinely wanted this journey to continue. We had so many more ideas, plans and
                things we wanted to build.
              </p>

              <p className={styles.quietPause}>
                But sometimes, circumstances are beyond our control.
                <br />
                This isn&apos;t how we imagined our story ending.
              </p>

              <div className={styles.gratitudeBox}>
                <p className={styles.gratitudeLead}>
                  To everyone who visited, supported, shared, appreciated or simply believed in what
                  we were building:
                </p>
                <p className={styles.gratitudeHighlight}>
                  Thank you. You were a part of this journey, and we will always be grateful.
                </p>
              </div>

              <div className={styles.hopeBox}>
                <p className={styles.hopeLead}>
                  And this is not the end of our story &mdash; only a quiet pause.
                </p>
                <p className={styles.hopeHighlight}>
                  We will be back soon. Behind the scenes, we are trying our very best to work
                  through everything and bring SwapSociety back to you stronger than ever.
                </p>
              </div>

              <p>
                Until we open our doors again, please hold on to the memories, experiences and
                connections we shared. We haven&apos;t given up &mdash; and we can&apos;t wait to
                welcome you back home.
              </p>
            </div>

            <footer className={styles.letterFooter}>
              <div className={styles.signOff}>
                <span className={styles.signOffLabel}>With love and gratitude,</span>
                <span className={styles.signOffTeam}>The SwapSociety Team</span>
              </div>
              <WarmHeartSticker width={48} className={styles.heartInline} />
            </footer>
          </motion.article>

          {/* Gentle inline music prompt when autoplay with sound was blocked */}
          {musicStatus.needsInteraction && !musicStatus.isPlaying && (
            <motion.div
              className={styles.inlineMusicWrap}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.55 }}
            >
              <button
                type="button"
                onClick={handleStartMusicFromCard}
                className={styles.inlineMusicBtn}
              >
                <MusicNoteSticker width={24} />
                <span>Play farewell music</span>
              </button>
            </motion.div>
          )}

          <p className={styles.footerNote}>
            SwapSociety &middot; Built for campus, pausing for now &mdash; see you again soon.
          </p>
        </div>
      </main>

      {/* Background YouTube player + minimal bottom-right dock */}
      <FarewellMusicPlayer
        ref={musicRef}
        nonce={nonce}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
}
