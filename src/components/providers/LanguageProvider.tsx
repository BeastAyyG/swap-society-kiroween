'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { lookupInstantTelugu, shouldSkipTranslation } from '@/lib/i18n/telugu';

export type AppLanguage = 'en' | 'te';

interface LanguageContextValue {
    language: AppLanguage;
    translating: boolean;
    toggleLanguage: () => void;
    setLanguage: (lang: AppLanguage) => void;
}

const LANG_STORAGE_KEY = 'swapsociety_lang';
const CACHE_STORAGE_KEY = 'swapsociety_te_cache_v1';
const TRANSLATABLE_ATTRS = ['placeholder', 'aria-label'] as const;

const LanguageContext = createContext<LanguageContextValue>({
    language: 'en',
    translating: false,
    toggleLanguage: () => {},
    setLanguage: () => {},
});

export function useLanguage() {
    return useContext(LanguageContext);
}

interface TrackedEntry {
    original: string;
    translated: string;
}

const langListeners = new Set<() => void>();

function subscribeLanguage(listener: () => void): () => void {
    langListeners.add(listener);
    if (typeof window === 'undefined') {
        return () => langListeners.delete(listener);
    }
    const onStorage = (e: StorageEvent) => {
        if (e.key === LANG_STORAGE_KEY) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        langListeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
}

function getLanguageSnapshot(): AppLanguage {
    try {
        return localStorage.getItem(LANG_STORAGE_KEY) === 'te' ? 'te' : 'en';
    } catch {
        return 'en';
    }
}

function getLanguageServerSnapshot(): AppLanguage {
    return 'en';
}

function writeLanguageStore(lang: AppLanguage) {
    try {
        localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
        // Ignore storage errors
    }
    for (const listener of langListeners) {
        listener();
    }
}

function isIgnoredElement(el: Element | null): boolean {
    if (!el) return true;
    const tag = el.tagName;
    if (
        tag === 'SCRIPT' ||
        tag === 'STYLE' ||
        tag === 'NOSCRIPT' ||
        tag === 'CODE' ||
        tag === 'PRE' ||
        tag === 'TEXTAREA' ||
        tag === 'SVG'
    ) {
        return true;
    }
    if (el.closest('svg, script, style, noscript, code, pre, [data-no-translate="true"], .notranslate')) {
        return true;
    }
    return false;
}

export default function LanguageProvider({ children }: { children: React.ReactNode }) {
    const language = useSyncExternalStore(
        subscribeLanguage,
        getLanguageSnapshot,
        getLanguageServerSnapshot
    );
    const [translating, setTranslating] = useState(false);

    const languageRef = useRef<AppLanguage>('en');
    const trackedNodesRef = useRef<Map<Text, TrackedEntry>>(new Map());
    const trackedAttrsRef = useRef<Map<Element, Map<string, TrackedEntry>>>(new Map());
    const clientCacheRef = useRef<Map<string, string>>(new Map());
    const pendingNodesRef = useRef<Set<Text>>(new Set());
    const pendingAttrsRef = useRef<Array<{ el: Element; attr: string }>>([]);
    const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const observerRef = useRef<MutationObserver | null>(null);
    const isApplyingRef = useRef(false);

    // Load persisted dynamic translation cache on mount
    useEffect(() => {
        try {
            const rawCache = localStorage.getItem(CACHE_STORAGE_KEY);
            if (rawCache) {
                const parsed = JSON.parse(rawCache) as Record<string, string>;
                for (const [k, v] of Object.entries(parsed)) {
                    if (typeof v === 'string') {
                        clientCacheRef.current.set(k, v);
                    }
                }
            }
        } catch {
            // Ignore storage errors
        }
    }, []);

    const persistCache = useCallback(() => {
        try {
            const entries = Array.from(clientCacheRef.current.entries()).slice(-500);
            localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
        } catch {
            // Ignore quota errors
        }
    }, []);

    const flushPendingTranslations = useCallback(async () => {
        if (languageRef.current !== 'te') {
            pendingNodesRef.current.clear();
            pendingAttrsRef.current = [];
            return;
        }

        const nodes = Array.from(pendingNodesRef.current).filter((n) => n.isConnected);
        const attrs = pendingAttrsRef.current.filter(({ el }) => el.isConnected);
        pendingNodesRef.current.clear();
        pendingAttrsRef.current = [];

        const missingStrings = new Set<string>();

        for (const node of nodes) {
            const entry = trackedNodesRef.current.get(node);
            if (!entry) continue;
            const trimmed = entry.original.trim();
            if (trimmed && !clientCacheRef.current.has(trimmed)) {
                missingStrings.add(trimmed);
            }
        }

        for (const { el, attr } of attrs) {
            const attrMap = trackedAttrsRef.current.get(el);
            const entry = attrMap?.get(attr);
            if (!entry) continue;
            const trimmed = entry.original.trim();
            if (trimmed && !clientCacheRef.current.has(trimmed)) {
                missingStrings.add(trimmed);
            }
        }

        if (missingStrings.size > 0) {
            setTranslating(true);
            try {
                // Fix 10: the translate route accepts at most 20 texts.
                const batch = Array.from(missingStrings).slice(0, 20);
                const res = await fetch('/api/translate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ texts: batch }),
                });
                if (res.ok) {
                    const data = (await res.json()) as { translations?: Record<string, string> };
                    if (data.translations) {
                        for (const [orig, trans] of Object.entries(data.translations)) {
                            if (typeof trans === 'string' && trans.trim()) {
                                clientCacheRef.current.set(orig, trans);
                            }
                        }
                        persistCache();
                    }
                }
            } catch {
                // Keep original text on network error
            } finally {
                setTranslating(false);
            }
        }

        if (languageRef.current !== 'te') return;

        isApplyingRef.current = true;
        try {
            for (const node of nodes) {
                if (!node.isConnected) continue;
                const entry = trackedNodesRef.current.get(node);
                if (!entry || node.nodeValue !== entry.original) continue;
                const trimmed = entry.original.trim();
                const translatedTrimmed = clientCacheRef.current.get(trimmed);
                if (!translatedTrimmed || translatedTrimmed === trimmed) continue;
                const finalStr = entry.original.replace(trimmed, translatedTrimmed);
                trackedNodesRef.current.set(node, { original: entry.original, translated: finalStr });
                node.nodeValue = finalStr;
            }

            for (const { el, attr } of attrs) {
                if (!el.isConnected) continue;
                const attrMap = trackedAttrsRef.current.get(el);
                const entry = attrMap?.get(attr);
                if (!entry || el.getAttribute(attr) !== entry.original) continue;
                const trimmed = entry.original.trim();
                const translatedTrimmed = clientCacheRef.current.get(trimmed);
                if (!translatedTrimmed || translatedTrimmed === trimmed) continue;
                const finalStr = entry.original.replace(trimmed, translatedTrimmed);
                attrMap!.set(attr, { original: entry.original, translated: finalStr });
                el.setAttribute(attr, finalStr);
            }
        } finally {
            isApplyingRef.current = false;
        }
    }, [persistCache]);

    const scheduleFlush = useCallback(() => {
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(() => {
            void flushPendingTranslations();
        }, 40);
    }, [flushPendingTranslations]);

    const processTextNode = useCallback(
        (node: Text) => {
            if (languageRef.current !== 'te') return;
            if (!node.isConnected || isIgnoredElement(node.parentElement)) return;

            const raw = node.nodeValue ?? '';
            const existing = trackedNodesRef.current.get(node);
            if (existing && raw === existing.translated) return;

            if (shouldSkipTranslation(raw)) return;

            const instant = lookupInstantTelugu(raw);
            if (instant) {
                trackedNodesRef.current.set(node, { original: raw, translated: instant });
                node.nodeValue = instant;
                return;
            }

            const trimmed = raw.trim();
            const cached = clientCacheRef.current.get(trimmed);
            if (cached) {
                const finalStr = raw.replace(trimmed, cached);
                trackedNodesRef.current.set(node, { original: raw, translated: finalStr });
                node.nodeValue = finalStr;
                return;
            }

            trackedNodesRef.current.set(node, { original: raw, translated: raw });
            pendingNodesRef.current.add(node);
            scheduleFlush();
        },
        [scheduleFlush]
    );

    const processElementAttrs = useCallback(
        (el: Element) => {
            if (languageRef.current !== 'te') return;
            if (!el.isConnected || isIgnoredElement(el)) return;

            for (const attr of TRANSLATABLE_ATTRS) {
                const raw = el.getAttribute(attr);
                if (!raw) continue;

                let attrMap = trackedAttrsRef.current.get(el);
                const existing = attrMap?.get(attr);
                if (existing && raw === existing.translated) continue;

                if (shouldSkipTranslation(raw)) continue;

                if (!attrMap) {
                    attrMap = new Map();
                    trackedAttrsRef.current.set(el, attrMap);
                }

                const instant = lookupInstantTelugu(raw);
                if (instant) {
                    attrMap.set(attr, { original: raw, translated: instant });
                    el.setAttribute(attr, instant);
                    continue;
                }

                const trimmed = raw.trim();
                const cached = clientCacheRef.current.get(trimmed);
                if (cached) {
                    const finalStr = raw.replace(trimmed, cached);
                    attrMap.set(attr, { original: raw, translated: finalStr });
                    el.setAttribute(attr, finalStr);
                    continue;
                }

                attrMap.set(attr, { original: raw, translated: raw });
                pendingAttrsRef.current.push({ el, attr });
                scheduleFlush();
            }
        },
        [scheduleFlush]
    );

    const translateSubtree = useCallback(
        (root: Node) => {
            if (languageRef.current !== 'te') return;

            isApplyingRef.current = true;
            try {
                if (root.nodeType === Node.TEXT_NODE) {
                    processTextNode(root as Text);
                    return;
                }

                if (root.nodeType !== Node.ELEMENT_NODE && root !== document.body) return;

                if (root.nodeType === Node.ELEMENT_NODE) {
                    const el = root as Element;
                    if (isIgnoredElement(el)) return;
                    processElementAttrs(el);
                    el.querySelectorAll('[placeholder], [aria-label]').forEach((child) => {
                        processElementAttrs(child);
                    });
                }

                const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
                let current = walker.nextNode();
                while (current) {
                    processTextNode(current as Text);
                    current = walker.nextNode();
                }
            } finally {
                isApplyingRef.current = false;
            }
        },
        [processElementAttrs, processTextNode]
    );

    const restoreAllEnglish = useCallback(() => {
        if (flushTimerRef.current) {
            clearTimeout(flushTimerRef.current);
            flushTimerRef.current = null;
        }
        pendingNodesRef.current.clear();
        pendingAttrsRef.current = [];

        isApplyingRef.current = true;
        try {
            for (const [node, entry] of trackedNodesRef.current.entries()) {
                if (node.isConnected && node.nodeValue === entry.translated) {
                    node.nodeValue = entry.original;
                }
            }
            trackedNodesRef.current.clear();

            for (const [el, attrMap] of trackedAttrsRef.current.entries()) {
                if (!el.isConnected) continue;
                for (const [attr, entry] of attrMap.entries()) {
                    if (el.getAttribute(attr) === entry.translated) {
                        el.setAttribute(attr, entry.original);
                    }
                }
            }
            trackedAttrsRef.current.clear();
        } finally {
            isApplyingRef.current = false;
        }
    }, []);

    useEffect(() => {
        languageRef.current = language;
        document.documentElement.lang = language === 'te' ? 'te' : 'en';

        if (language === 'en') {
            observerRef.current?.disconnect();
            observerRef.current = null;
            restoreAllEnglish();
            return;
        }

        // Translate current page cleanly
        translateSubtree(document.body);
        document.body.querySelectorAll('[placeholder], [aria-label]').forEach((el) => {
            processElementAttrs(el);
        });

        const observer = new MutationObserver((mutations) => {
            if (isApplyingRef.current || languageRef.current !== 'te') return;
            for (const m of mutations) {
                if (m.type === 'characterData') {
                    processTextNode(m.target as Text);
                } else if (m.type === 'childList') {
                    m.addedNodes.forEach((added) => {
                        translateSubtree(added);
                    });
                } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
                    processElementAttrs(m.target as Element);
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['placeholder', 'aria-label'],
        });
        observerRef.current = observer;

        return () => {
            observer.disconnect();
            if (observerRef.current === observer) {
                observerRef.current = null;
            }
        };
    }, [language, processElementAttrs, processTextNode, restoreAllEnglish, translateSubtree]);

    const setLanguage = useCallback((lang: AppLanguage) => {
        if (lang === 'en') setTranslating(false);
        writeLanguageStore(lang);
    }, []);

    const toggleLanguage = useCallback(() => {
        const next: AppLanguage = getLanguageSnapshot() === 'en' ? 'te' : 'en';
        if (next === 'en') setTranslating(false);
        writeLanguageStore(next);
    }, []);

    return (
        <LanguageContext.Provider value={{ language, translating, toggleLanguage, setLanguage }}>
            {children}
        </LanguageContext.Provider>
    );
}
