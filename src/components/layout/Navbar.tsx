'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Search,
    User,
    Menu,
    X,
    Plus,
    Heart,
    MessageCircle,
    LogIn,
    LogOut,
    Sun,
    Moon,
    ChevronDown,
    Settings,
    Package,
    HandCoins,
    Languages,
} from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import Logo from '@/components/ui/Logo';
import {
    CodexHeartIcon,
    CodexMessageIcon,
    CodexThemeIcon,
} from '@/components/ui/CodexIcons';
import styles from './Navbar.module.css';

export default function Navbar() {
    const [scrolled, setScrolled] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchFocused, setSearchFocused] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [showUserMenu, setShowUserMenu] = useState(false);
    const { theme, blackMarketMode, mounted, toggleTheme, exitBlackMarket } = useTheme();
    const { language, toggleLanguage } = useLanguage();
    const { user, profile, logOut } = useAuth();
    const router = useRouter();
    const userMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Close user menu on outside click
    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
                setShowUserMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const trendingSearches = ['MacBook Air', 'Textbooks', 'Nike Shoes', 'Bluetooth Speaker'];
    const categories = ['Electronics', 'Clothing', 'Books', 'Furniture', 'Shoes'];

    const handleSearchSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (searchQuery.trim()) {
            setShowSuggestions(false);
            router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
        }
    };

    const handleSearchFocus = () => {
        setSearchFocused(true);
        setShowSuggestions(true);
    };

    const handleSearchBlur = () => {
        setSearchFocused(false);
        setTimeout(() => setShowSuggestions(false), 200);
    };

    const handleLogout = async () => {
        await logOut();
        setShowUserMenu(false);
        setMenuOpen(false);
    };

    const avatarUrl = profile?.avatar || user?.photoURL || '';
    const displayName = profile?.name || user?.displayName || 'User';

    return (
        <>
            <nav className={`${styles.navbar} ${scrolled ? styles.scrolled : ''}`}>
                <div className={`container ${styles.inner}`}>
                    {/* Logo */}
                    <Link href="/" className={styles.logo} data-no-translate="true">
                        <Logo size={28} />
                        <span className={styles.logoText}>
                            Swap<span className={styles.logoAccent}>Society</span>
                        </span>
                    </Link>

                    {/* Search Bar with Autocomplete */}
                    <div className={styles.searchContainer}>
                        <div className={`${styles.searchWrapper} ${searchFocused ? styles.searchActive : ''}`}>
                            <Search size={18} className={styles.searchIcon} />
                            <input
                                type="text"
                                placeholder="Search for anything..."
                                className={styles.searchInput}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSearchSubmit();
                                }}
                                onFocus={handleSearchFocus}
                                onBlur={handleSearchBlur}
                                aria-label="Search items"
                            />
                            {searchQuery && (
                                <button
                                    className={styles.clearSearch}
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Clear search"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {/* Search Dropdown */}
                        <AnimatePresence>
                            {showSuggestions && (
                                <motion.div
                                    className={styles.searchDropdown}
                                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                                    transition={{ duration: 0.15 }}
                                >
                                    {searchQuery ? (
                                        <>
                                            <div className={styles.dropdownSection}>
                                                <span className={styles.dropdownLabel}>Results</span>
                                                <Link href={`/explore?q=${encodeURIComponent(searchQuery)}`} className={styles.dropdownItem}>
                                                    <Search size={14} /> Search for &quot;{searchQuery}&quot;
                                                </Link>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className={styles.dropdownSection}>
                                                <span className={styles.dropdownLabel}>Trending Searches</span>
                                                {trendingSearches.map((s) => (
                                                    <button
                                                        key={s}
                                                        className={styles.dropdownItem}
                                                        onMouseDown={(e) => {
                                                            e.preventDefault();
                                                            setSearchQuery(s);
                                                            setShowSuggestions(false);
                                                            router.push(`/explore?q=${encodeURIComponent(s)}`);
                                                        }}
                                                    >
                                                        <Search size={14} /> {s}
                                                    </button>
                                                ))}
                                            </div>
                                            <div className={styles.dropdownDivider} />
                                            <div className={styles.dropdownSection}>
                                                <span className={styles.dropdownLabel}>Categories</span>
                                                {categories.map((c) => (
                                                    <Link
                                                        key={c}
                                                        href={`/explore?category=${c.toLowerCase()}`}
                                                        className={styles.dropdownItem}
                                                    >
                                                        {c}
                                                    </Link>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {/* Desktop Nav */}
                    <div className={styles.navActions}>
                        <Link href="/explore" className={`${styles.navLink} ${styles.desktopOnly}`}>
                            Explore
                        </Link>

                        <Link href="/listing/create" className={`btn btn-primary ${styles.sellBtn} ${styles.desktopOnly}`}>
                            <Plus size={16} />
                            <span>Sell / Rent</span>
                        </Link>

                        <Link
                            href="/wishlist"
                            className={`${styles.iconBtn} ${styles.desktopOnly}`}
                            title="Wishlist"
                            aria-label="Wishlist"
                            data-codex-host=""
                        >
                            <CodexHeartIcon size={20} />
                        </Link>

                        <Link
                            href="/messages"
                            className={`${styles.iconBtn} ${styles.desktopOnly}`}
                            title="Messages"
                            aria-label="Messages"
                            data-codex-host=""
                        >
                            <CodexMessageIcon size={20} />
                        </Link>


                        {mounted && blackMarketMode && (
                            <button
                                type="button"
                                className={styles.bmBadge}
                                onClick={exitBlackMarket}
                                title="Exit Black Market dark theme"
                                aria-label="Exit Black Market mode"
                            >
                                <span className={styles.bmBadgeLabel}>Black Market</span>
                                <X size={12} />
                            </button>
                        )}

                        {/* Translate Toggle (English <-> Telugu) */}
                        <button
                            type="button"
                            className={`${styles.translateBtn} ${language === 'te' ? styles.translateBtnActive : ''}`}
                            onClick={toggleLanguage}
                            title={language === 'te' ? 'Switch back to English' : 'Translate to Telugu (తెలుగు)'}
                            aria-label={language === 'te' ? 'Switch back to English' : 'Translate website to Telugu'}
                            aria-pressed={language === 'te'}
                            data-no-translate="true"
                        >
                            <Languages size={15} className={styles.translateIcon} />
                            <span className={styles.translateOptions}>
                                <span className={language === 'en' ? styles.translateOptActive : styles.translateOpt}>EN</span>
                                <span className={styles.translateSep}>/</span>
                                <span className={language === 'te' ? styles.translateOptActive : styles.translateOpt}>తె</span>
                            </span>
                        </button>

                        {/* Theme Toggle */}
                        <button
                            className={styles.iconBtn}
                            onClick={toggleTheme}
                            title={mounted ? (theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode') : 'Toggle theme'}
                            aria-label="Toggle theme"
                            data-codex-host=""
                        >
                            {mounted ? (
                                <motion.div
                                    key={theme}
                                    initial={{ rotate: -90, opacity: 0 }}
                                    animate={{ rotate: 0, opacity: 1 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <CodexThemeIcon size={20} isDark={theme === 'dark'} />
                                </motion.div>
                            ) : (
                                <CodexThemeIcon size={20} isDark={false} />
                            )}
                        </button>

                        {/* Auth: User Menu or Login Button */}
                        {user ? (
                            <div className={styles.userMenuContainer} ref={userMenuRef}>
                                <button
                                    className={styles.avatarBtn}
                                    onClick={() => setShowUserMenu(!showUserMenu)}
                                    aria-label="User menu"
                                >
                                    {avatarUrl ? (
                                        <Image
                                            src={avatarUrl}
                                            alt={displayName}
                                            width={32}
                                            height={32}
                                            className={styles.avatarImg}
                                            unoptimized
                                        />
                                    ) : (
                                        <div className={styles.avatarFallback}>
                                            {displayName.charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    <ChevronDown size={14} className={`${styles.chevron} ${showUserMenu ? styles.chevronUp : ''}`} />
                                </button>

                                <AnimatePresence>
                                    {showUserMenu && (
                                        <motion.div
                                            className={styles.userDropdown}
                                            initial={{ opacity: 0, y: -8, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: -8, scale: 0.95 }}
                                            transition={{ duration: 0.15 }}
                                        >
                                            <div className={styles.userDropdownHeader}>
                                                <p className={styles.userName}>{displayName}</p>
                                                <p className={styles.userEmail}>{user.email}</p>
                                            </div>
                                            <div className={styles.userDropdownDivider} />
                                            <Link href="/profile" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <User size={16} /> My Profile
                                            </Link>
                                            <Link href="/my-listings" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <Package size={16} /> My Listings
                                            </Link>
                                            <Link href="/offers" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <HandCoins size={16} /> Offers
                                            </Link>
                                            <Link href="/messages" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <MessageCircle size={16} /> Messages
                                            </Link>
                                            <Link href="/wishlist" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <Heart size={16} /> Wishlist
                                            </Link>
                                            <Link href="/profile" className={styles.userDropdownItem} onClick={() => setShowUserMenu(false)}>
                                                <Settings size={16} /> Settings
                                            </Link>
                                            <div className={styles.userDropdownDivider} />
                                            <button className={styles.userDropdownItem} onClick={handleLogout}>
                                                <LogOut size={16} /> Log Out
                                            </button>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        ) : (
                            <Link href="/auth/login" className={`btn btn-secondary ${styles.authBtn} ${styles.desktopOnly}`}>
                                <LogIn size={16} />
                                <span>Login</span>
                            </Link>
                        )}
                    </div>

                    {/* Mobile Menu Toggle */}
                    <button
                        className={styles.menuToggle}
                        onClick={() => setMenuOpen(!menuOpen)}
                        aria-label="Toggle menu"
                    >
                        {menuOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                </div>
            </nav>

            {/* Mobile Menu */}
            <AnimatePresence>
                {menuOpen && (
                    <motion.div
                        className={styles.mobileMenu}
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.2 }}
                    >
                        <form
                            className={styles.mobileSearchWrapper}
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (searchQuery.trim()) {
                                    setMenuOpen(false);
                                    router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
                                }
                            }}
                        >
                            <Search size={18} className={styles.searchIcon} />
                            <input
                                type="text"
                                placeholder="Search for anything..."
                                className={styles.searchInput}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Search items"
                            />
                        </form>

                        {user && (
                            <div className={styles.mobileUserInfo}>
                                {avatarUrl ? (
                                    <Image
                                        src={avatarUrl}
                                        alt={displayName}
                                        width={40}
                                        height={40}
                                        className={styles.avatarImg}
                                        unoptimized
                                    />
                                ) : (
                                    <div className={styles.avatarFallback} style={{ width: 40, height: 40, fontSize: 16 }}>
                                        {displayName.charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div>
                                    <p className={styles.userName}>{displayName}</p>
                                    <p className={styles.userEmail}>{user.email}</p>
                                </div>
                            </div>
                        )}

                        <Link href="/explore" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                            Explore
                        </Link>
                        <Link href="/listing/create" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                            Sell / Rent an Item
                        </Link>
                        <Link href="/wishlist" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                            Wishlist
                        </Link>
                        <Link href="/messages" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                            Messages
                        </Link>

                        {user && (
                            <>
                                <Link href="/profile" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                                    My Profile
                                </Link>
                                <Link href="/my-listings" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                                    My Listings
                                </Link>
                                <Link href="/offers" className={styles.mobileLink} onClick={() => setMenuOpen(false)}>
                                    Offers
                                </Link>
                            </>
                        )}

                        <div className={styles.mobileDivider} />
                        <button className={styles.themeMobileBtn} onClick={toggleTheme}>
                            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                        </button>

                        {user ? (
                            <button
                                className={`btn btn-secondary btn-full ${styles.mobileAuthBtn}`}
                                onClick={handleLogout}
                            >
                                <LogOut size={16} />
                                Log Out
                            </button>
                        ) : (
                            <Link
                                href="/auth/login"
                                className={`btn btn-primary btn-full ${styles.mobileAuthBtn}`}
                                onClick={() => setMenuOpen(false)}
                            >
                                <LogIn size={16} />
                                Login / Sign Up
                            </Link>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
