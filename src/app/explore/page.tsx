'use client';

import { useState, useEffect, useCallback, Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X, Plus, PackageSearch, Building2 } from 'lucide-react';
import ListingCard from '@/components/listing/ListingCard';
import SkeletonCard from '@/components/ui/SkeletonCard';
import Segmented from '@/components/ui/Segmented';
import SellingForm from '@/components/marketplace/SellingForm';
import CampusEssentialsSection from '@/components/marketplace/CampusEssentialsSection';
import { useTheme } from '@/components/providers/ThemeProvider';
import { useAuth } from '@/components/providers/AuthProvider';
import { getListings } from '@/lib/listings';
import { isListingInHostel } from '@/lib/utils';
import { Category, ListingStatus, ItemType, Listing } from '@/types';
import styles from './page.module.css';

type ExploreSection = 'market' | 'essentials';
type ItemFilter = 'all' | ItemType;

function ExploreContent() {
    const searchParams = useSearchParams();
    const initialCategory = (searchParams.get('category') as Category | 'all') || 'all';
    const initialSearch = searchParams.get('q') || '';
    const initialType = (searchParams.get('itemType') as ItemFilter) || 'all';
    const initialSectionParam = searchParams.get('section');

    const { blackMarketMode, mounted, enterBlackMarket, exitBlackMarket } = useTheme();

    const hasExplicitFilter = Boolean(
        initialSearch || initialCategory !== 'all' || initialType !== 'all'
    );

    const [activeSection, setActiveSection] = useState<ExploreSection>(() => {
        if (initialSectionParam === 'campus-essentials') return 'essentials';
        if (initialSectionParam === 'black-market' || hasExplicitFilter) return 'market';
        return 'essentials';
    });

    const [listings, setListings] = useState<Listing[]>([]);
    const [allListings, setAllListings] = useState<Listing[]>([]);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState(initialSearch);
    const [itemType, setItemType] = useState<ItemFilter>(initialType);
    const [selectedCategory, setSelectedCategory] = useState<'all' | Category>(initialCategory);
    const [showSellingForm, setShowSellingForm] = useState(false);

    const { profile, user } = useAuth();
    const userHostel = profile?.hostel?.trim() || '';

    useEffect(() => {
        if (!mounted) return;
        let active = true;
        void Promise.resolve().then(() => {
            if (!active) return;
            if (initialSectionParam === 'campus-essentials') {
                setActiveSection('essentials');
                exitBlackMarket();
            } else if (initialSectionParam === 'black-market') {
                setActiveSection('market');
                enterBlackMarket();
            } else if (blackMarketMode && !hasExplicitFilter) {
                setActiveSection('market');
            }
        });
        return () => {
            active = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mounted, initialSectionParam]);

    useEffect(() => {
        if (!mounted || blackMarketMode || activeSection !== 'market') return;
        let active = true;
        void Promise.resolve().then(() => {
            if (active) setActiveSection('essentials');
        });
        return () => {
            active = false;
        };
    }, [mounted, blackMarketMode, activeSection]);

    const fetchListings = useCallback(async () => {
        setLoading(true);
        try {
            const [filteredResults, fullResults] = await Promise.all([
                getListings({
                    itemType: itemType === 'all' ? undefined : itemType,
                    category: selectedCategory === 'all' ? undefined : selectedCategory,
                    search: search || undefined,
                    status: 'active',
                    showSold: false,
                }),
                getListings({ showSold: true }),
            ]);
            setListings(filteredResults);
            setAllListings(fullResults);
        } catch (err) {
            console.error('Failed to fetch listings:', err);
        } finally {
            setLoading(false);
        }
    }, [itemType, selectedCategory, search]);

    useEffect(() => {
        const timer = setTimeout(fetchListings, 200);
        return () => clearTimeout(timer);
    }, [fetchListings]);

    const handleCardStatusChange = (id: string, newStatus: ListingStatus) => {
        setListings((prev) => prev.map((i) => (i.id === id ? { ...i, status: newStatus } : i)));
        setAllListings((prev) => prev.map((i) => (i.id === id ? { ...i, status: newStatus } : i)));
    };

    const handleSectionChange = (section: ExploreSection) => {
        setActiveSection(section);
        setShowSellingForm(false);
        if (section === 'market') {
            enterBlackMarket();
        } else if (blackMarketMode) {
            exitBlackMarket();
        }
    };

    const resetFilters = () => {
        setItemType('all');
        setSelectedCategory('all');
        setSearch('');
    };

    const isMarket = activeSection === 'market';
    const hasFilters = itemType !== 'all' || selectedCategory !== 'all' || Boolean(search);

    const marketHostelListings = useMemo(() => {
        if (!userHostel) return [];
        return listings.filter((l) => isListingInHostel(l, userHostel));
    }, [listings, userHostel]);

    const availableCount = allListings.filter(
        (l) => l.status === 'active' && (!userHostel || isListingInHostel(l, userHostel))
    ).length;

    return (
        <div className={styles.page}>
            <div className="container">
                <Segmented
                    ariaLabel="Marketplace section"
                    value={activeSection}
                    onChange={handleSectionChange}
                    options={[
                        { value: 'essentials', label: 'Essentials' },
                        { value: 'market', label: 'Black Market' },
                    ]}
                />

                <div className={styles.header}>
                    <div className={styles.headerText}>
                        <h1 className={styles.title}>
                            {isMarket ? 'Market' : 'Essentials'}
                        </h1>
                        <span className={styles.count}>
                            {loading
                                ? 'Updating…'
                                : userHostel
                                    ? `${availableCount} items in ${userHostel}`
                                    : `${availableCount} items`}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowSellingForm((v) => !v)}
                        className={styles.sellBtn}
                        aria-expanded={showSellingForm}
                    >
                        <Plus size={18} />
                        <span>List item</span>
                    </button>
                </div>

                <AnimatePresence>
                    {showSellingForm && (
                        <motion.div
                            key="form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.25, ease: 'easeOut' }}
                            className={styles.formWrap}
                        >
                            <SellingForm
                                defaultItemType={isMarket ? undefined : 'non-perishable'}
                                defaultListingType={isMarket ? undefined : 'both'}
                                onSuccess={() => {
                                    setShowSellingForm(false);
                                    fetchListings();
                                }}
                                onCancel={() => setShowSellingForm(false)}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>

                {isMarket ? (
                    <div className={styles.panel}>
                        <div className={styles.toolbar}>
                            <div className={styles.searchBar}>
                                <Search size={17} className={styles.searchIcon} />
                                <input
                                    type="text"
                                    placeholder="Search"
                                    className={styles.searchInput}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch('')}
                                        className={styles.clearBtn}
                                        aria-label="Clear search"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {userHostel && (
                                <div className={styles.hostelBar} title={`Your Hostel: ${userHostel}`}>
                                    <Building2 size={15} />
                                    <span>{userHostel}</span>
                                </div>
                            )}
                        </div>

                        {!userHostel ? (
                            <div className={styles.hostelSelectPrompt}>
                                <Building2 size={36} className={styles.hostelPromptIcon} />
                                <h2 className={styles.hostelPromptTitle}>Hostel Profile Required</h2>
                                <p className={styles.hostelPromptDesc}>
                                    {user
                                        ? 'Please set your hostel name and room number in your profile to view items available in your hostel.'
                                        : 'Please log in with your Campus account to see items available in your hostel.'}
                                </p>
                                <div className={styles.emptyActions}>
                                    <Link href={user ? '/profile' : '/auth/login'} className={styles.sellBtn}>
                                        <span>{user ? 'Complete Profile' : 'Log In'}</span>
                                    </Link>
                                </div>
                            </div>
                        ) : loading ? (
                            <div className={styles.grid}>
                                {Array.from({ length: 6 }, (_, i) => (
                                    <SkeletonCard key={i} />
                                ))}
                            </div>
                        ) : marketHostelListings.length === 0 ? (
                            <div className={styles.empty}>
                                <PackageSearch size={36} strokeWidth={1.5} className={styles.emptyIcon} />
                                <p className={styles.emptyTitle}>No Black Market items in {userHostel} yet</p>
                                <p className={styles.emptyHint}>
                                    {hasFilters ? 'Try clearing your search filters.' : `Be the first to list an item in ${userHostel}.`}
                                </p>
                                <div className={styles.emptyActions}>
                                    {hasFilters && (
                                        <button type="button" onClick={resetFilters} className={styles.ghostBtn}>
                                            Clear filters
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setShowSellingForm(true)}
                                        className={styles.sellBtn}
                                    >
                                        <Plus size={16} />
                                        <span>List item</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className={styles.grid}>
                                {marketHostelListings.map((listing, i) => (
                                    <ListingCard
                                        key={listing.id}
                                        listing={listing}
                                        index={i}
                                        onStatusChange={handleCardStatusChange}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <CampusEssentialsSection
                        listings={allListings}
                        loading={loading}
                        userHostel={userHostel}
                        onRefresh={fetchListings}
                        onStatusChange={handleCardStatusChange}
                    />
                )}
            </div>
        </div>
    );
}

export default function ExplorePage() {
    return (
        <Suspense fallback={<div className="container" style={{ padding: '100px 0', textAlign: 'center' }}>Loading…</div>}>
            <ExploreContent />
        </Suspense>
    );
}
