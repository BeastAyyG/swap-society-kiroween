'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

type Theme = 'dark' | 'light';

interface ThemeContextType {
    theme: Theme;
    blackMarketMode: boolean;
    mounted: boolean;
    toggleTheme: () => void;
    enterBlackMarket: () => void;
    exitBlackMarket: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
    theme: 'light',
    blackMarketMode: false,
    mounted: false,
    toggleTheme: () => {},
    enterBlackMarket: () => {},
    exitBlackMarket: () => {},
});

export function useTheme() {
    return useContext(ThemeContext);
}

const THEME_KEY = 'ss-theme';
const BM_KEY = 'ss-black-market';
const PRE_BM_THEME_KEY = 'ss-pre-bm-theme';

function applyThemeAttributes(theme: Theme, blackMarket: boolean) {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-black-market', blackMarket ? 'true' : 'false');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    // Initialize consistently with SSR to prevent React hydration mismatches
    const [theme, setTheme] = useState<Theme>('light');
    const [blackMarketMode, setBlackMarketMode] = useState<boolean>(false);
    const [mounted, setMounted] = useState<boolean>(false);

    useEffect(() => {
        let active = true;
        void Promise.resolve().then(() => {
            if (!active) return;
            try {
                const isBm = localStorage.getItem(BM_KEY) === 'true';
                const storedTheme = localStorage.getItem(THEME_KEY) as Theme | null;
                const resolvedTheme: Theme = isBm ? 'dark' : storedTheme || 'light';

                setBlackMarketMode(isBm);
                setTheme(resolvedTheme);
                applyThemeAttributes(resolvedTheme, isBm);
            } catch {
                applyThemeAttributes('light', false);
            } finally {
                setMounted(true);
            }
        });
        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!mounted) return;
        applyThemeAttributes(theme, blackMarketMode);
    }, [theme, blackMarketMode, mounted]);

    const toggleTheme = useCallback(() => {
        setTheme((prev) => {
            const next: Theme = prev === 'dark' ? 'light' : 'dark';
            const nextBm = next === 'light' ? false : blackMarketMode;
            if (next === 'light' && blackMarketMode) {
                setBlackMarketMode(false);
                try {
                    localStorage.setItem(BM_KEY, 'false');
                } catch {
                    // ignore
                }
            }
            try {
                localStorage.setItem(THEME_KEY, next);
            } catch {
                // ignore
            }
            applyThemeAttributes(next, nextBm);
            return next;
        });
    }, [blackMarketMode]);

    const enterBlackMarket = useCallback(() => {
        try {
            if (!blackMarketMode) {
                const attrTheme =
                    typeof document !== 'undefined'
                        ? (document.documentElement.getAttribute('data-theme') as Theme | null)
                        : null;
                const currentStandard: Theme =
                    attrTheme === 'dark' || attrTheme === 'light'
                        ? attrTheme
                        : (localStorage.getItem(THEME_KEY) as Theme | null) === 'dark'
                          ? 'dark'
                          : 'light';
                localStorage.setItem(PRE_BM_THEME_KEY, currentStandard);
            }
            localStorage.setItem(BM_KEY, 'true');
            localStorage.setItem(THEME_KEY, 'dark');
        } catch {
            // ignore
        }
        setBlackMarketMode(true);
        setTheme('dark');
        applyThemeAttributes('dark', true);
    }, [blackMarketMode]);

    const exitBlackMarket = useCallback(() => {
        let restored: Theme = 'light';
        try {
            const preBm = localStorage.getItem(PRE_BM_THEME_KEY) as Theme | null;
            restored = preBm === 'dark' ? 'dark' : 'light';
            localStorage.setItem(BM_KEY, 'false');
            localStorage.setItem(THEME_KEY, restored);
        } catch {
            // ignore
        }
        setBlackMarketMode(false);
        setTheme(restored);
        applyThemeAttributes(restored, false);
    }, []);

    return (
        <ThemeContext.Provider
            value={{
                theme,
                blackMarketMode,
                mounted,
                toggleTheme,
                enterBlackMarket,
                exitBlackMarket,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}
