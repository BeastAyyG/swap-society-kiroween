'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { MusicNoteSticker } from './FarewellStickers';
import styles from './FarewellMusicPlayer.module.css';

const YOUTUBE_VIDEO_ID = '8jsexcZyPBw';
const TARGET_VOLUME = 22;
const IFRAME_ID = 'farewell-youtube-player';

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string,
    options: {
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { target: YTPlayer; data: number }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface FarewellMusicHandle {
  playWithSound: () => void;
}

interface FarewellMusicPlayerProps {
  nonce?: string;
  onStatusChange?: (status: {
    isPlaying: boolean;
    isMuted: boolean;
    needsInteraction: boolean;
  }) => void;
}

const emptySubscribe = () => () => {};

const FarewellMusicPlayer = forwardRef<FarewellMusicHandle, FarewellMusicPlayerProps>(
  function FarewellMusicPlayer({ nonce, onStatusChange }, ref) {
    const playerRef = useRef<YTPlayer | null>(null);
    const userPausedRef = useRef(false);
    const readyRef = useRef(false);
    const [isReady, setIsReady] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [needsInteraction, setNeedsInteraction] = useState(true);

    const embedOrigin = useSyncExternalStore(
      emptySubscribe,
      () => window.location.origin,
      () => ''
    );

    useEffect(() => {
      onStatusChange?.({ isPlaying, isMuted, needsInteraction });
    }, [isPlaying, isMuted, needsInteraction, onStatusChange]);

    const syncFromPlayer = useCallback((player: YTPlayer) => {
      try {
        const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
        const bufferingCode = window.YT?.PlayerState?.BUFFERING ?? 3;
        const state = player.getPlayerState();
        const playing = state === playingCode || state === bufferingCode;
        const muted = player.isMuted();
        setIsPlaying(playing);
        setIsMuted(muted);
        if (playing && !muted) {
          setNeedsInteraction(false);
        }
      } catch {
        // Ignore transient iframe bridge reads
      }
    }, []);

    const startWithSound = useCallback(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current) return;
      userPausedRef.current = false;
      try {
        player.unMute();
        player.setVolume(TARGET_VOLUME);
        player.playVideo();
        setIsMuted(false);
        setNeedsInteraction(false);
        window.setTimeout(() => syncFromPlayer(player), 250);
      } catch {
        setNeedsInteraction(true);
      }
    }, [syncFromPlayer]);

    useImperativeHandle(
      ref,
      () => ({
        playWithSound: startWithSound,
      }),
      [startWithSound]
    );

    // Attach YouTube IFrame API to the real embed iframe
    useEffect(() => {
      if (!embedOrigin) return;
      let cancelled = false;
      let checkTimer: number | undefined;

      const initPlayer = () => {
        if (cancelled || !window.YT?.Player || playerRef.current) return;
        const el = document.getElementById(IFRAME_ID);
        if (!el) return;

        playerRef.current = new window.YT.Player(IFRAME_ID, {
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              readyRef.current = true;
              setIsReady(true);
              try {
                target.setVolume(TARGET_VOLUME);
                target.unMute();
                target.playVideo();
              } catch {
                // Autoplay blocked by browser
              }

              checkTimer = window.setTimeout(() => {
                if (cancelled) return;
                try {
                  const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
                  const state = target.getPlayerState();
                  const muted = target.isMuted();
                  if (state === playingCode && !muted) {
                    setIsPlaying(true);
                    setIsMuted(false);
                    setNeedsInteraction(false);
                  } else {
                    setIsPlaying(state === playingCode);
                    setIsMuted(muted);
                    setNeedsInteraction(true);
                  }
                } catch {
                  setNeedsInteraction(true);
                }
              }, 900);
            },
            onStateChange: ({ target, data }) => {
              if (cancelled) return;
              const playingCode = window.YT?.PlayerState?.PLAYING ?? 1;
              const endedCode = window.YT?.PlayerState?.ENDED ?? 0;
              const pausedCode = window.YT?.PlayerState?.PAUSED ?? 2;

              if (data === endedCode) {
                // Extra loop safety in addition to playlist=VIDEO_ID
                target.playVideo();
                return;
              }
              if (data === playingCode) {
                const muted = target.isMuted();
                setIsPlaying(true);
                setIsMuted(muted);
                if (!muted) setNeedsInteraction(false);
              } else if (data === pausedCode) {
                setIsPlaying(false);
              }
            },
            onError: () => {
              if (!cancelled) {
                setIsPlaying(false);
                setNeedsInteraction(true);
              }
            },
          },
        });
      };

      if (window.YT?.Player) {
        initPlayer();
      } else {
        const prevReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          prevReady?.();
          initPlayer();
        };

        if (!document.querySelector('script[data-yt-iframe-api="true"]')) {
          const script = document.createElement('script');
          script.src = 'https://www.youtube.com/iframe_api';
          script.async = true;
          script.dataset.ytIframeApi = 'true';
          if (nonce) script.nonce = nonce;
          document.head.appendChild(script);
        }
      }

      return () => {
        cancelled = true;
        if (checkTimer) window.clearTimeout(checkTimer);
        try {
          playerRef.current?.destroy();
        } catch {
          // Ignore cleanup errors
        }
        playerRef.current = null;
        readyRef.current = false;
      };
    }, [embedOrigin, nonce]);

    // Start playback on first visitor interaction if browser blocked autoplay
    useEffect(() => {
      if (!needsInteraction) return;

      const handleFirstInteraction = (event: Event) => {
        if (userPausedRef.current || !readyRef.current) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-farewell-music-dock="true"]')) return;
        startWithSound();
      };

      window.addEventListener('pointerdown', handleFirstInteraction, { once: true });
      window.addEventListener('keydown', handleFirstInteraction, { once: true });

      return () => {
        window.removeEventListener('pointerdown', handleFirstInteraction);
        window.removeEventListener('keydown', handleFirstInteraction);
      };
    }, [needsInteraction, startWithSound]);

    const handleTogglePlay = () => {
      const player = playerRef.current;
      if (!player || !readyRef.current) return;
      if (isPlaying) {
        userPausedRef.current = true;
        player.pauseVideo();
        setIsPlaying(false);
      } else {
        startWithSound();
      }
    };

    const handleToggleMute = () => {
      const player = playerRef.current;
      if (!player || !readyRef.current) return;
      if (isMuted) {
        player.unMute();
        player.setVolume(TARGET_VOLUME);
        setIsMuted(false);
        if (!isPlaying && !userPausedRef.current) {
          player.playVideo();
        }
        setNeedsInteraction(false);
      } else {
        player.mute();
        setIsMuted(true);
      }
    };

    const iframeSrc = embedOrigin
      ? `https://www.youtube.com/embed/${YOUTUBE_VIDEO_ID}?enablejsapi=1&autoplay=1&loop=1&playlist=${YOUTUBE_VIDEO_ID}&controls=0&rel=0&modestbranding=1&playsinline=1&origin=${encodeURIComponent(embedOrigin)}`
      : undefined;

    return (
      <>
        {/* Hidden non-interfering real YouTube iframe player */}
        {iframeSrc && (
          <div className={styles.playerFrameWrap} aria-hidden="true">
            <iframe
              id={IFRAME_ID}
              src={iframeSrc}
              title="Farewell background music"
              allow="autoplay; encrypted-media"
              tabIndex={-1}
              className={styles.playerFrame}
            />
          </div>
        )}

        {/* Minimal floating bottom-right glass music controller */}
        <aside
          className={styles.musicDock}
          data-farewell-music-dock="true"
          aria-label="Farewell music controls"
        >
          {needsInteraction && !isPlaying ? (
            <button
              type="button"
              onClick={startWithSound}
              disabled={!isReady}
              className={styles.playPromptBtn}
            >
              <MusicNoteSticker width={24} />
              <span>Play farewell music</span>
            </button>
          ) : (
            <div className={styles.controlsBar}>
              <div
                className={`${styles.equalizer} ${isPlaying && !isMuted ? styles.equalizerActive : ''}`}
                aria-hidden="true"
              >
                <span />
                <span />
                <span />
              </div>

              <span className={styles.trackLabel}>
                {isPlaying ? (isMuted ? 'Muted' : 'Playing') : 'Paused'}
              </span>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!isReady}
                className={styles.iconBtn}
                aria-label={isPlaying ? 'Pause farewell music' : 'Play farewell music'}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                disabled={!isReady}
                className={styles.iconBtn}
                aria-label={isMuted ? 'Unmute farewell music' : 'Mute farewell music'}
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          )}
        </aside>
      </>
    );
  }
);

export default FarewellMusicPlayer;
