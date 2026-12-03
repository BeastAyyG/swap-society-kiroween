'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import type { ComponentType } from 'react';
import { Search, X, Plus, PackageSearch, Building2 } from 'lucide-react';
import {
    CodexLayersIcon,
    CodexLaptopIcon,
    CodexBikeIcon,
    CodexBookIcon,
    CodexFurnitureIcon,
    CodexHeadphonesIcon,
    CodexBackpackIcon,
    type CodexIconProps,
} from '@/components/ui/CodexIcons';
import ListingCard from '@/components/listing/ListingCard';
import SkeletonCard from '@/components/ui/SkeletonCard';
import Segmented from '@/components/ui/Segmented';
import SellingForm from '@/components/marketplace/SellingForm';
import { isListingInHostel } from '@/lib/utils';
import type { Category, Listing, ListingStatus } from '@/types';
import styles from './CampusEssentialsSection.module.css';

export interface EssentialsCategoryOption {
    id: string;
    label: string;
    category: Category | 'all';
    icon: ComponentType<CodexIconProps>;
}

export const ESSENTIALS_CATEGORIES: EssentialsCategoryOption[] = [
    { id: 'all', label: 'All', category: 'all', icon: CodexLayersIcon },
    { id: 'electronics', label: 'Tech', category: 'electronics', icon: CodexLaptopIcon },
    { id: 'sports', label: 'Bikes & Sports', category: 'sports', icon: CodexBikeIcon },
    { id: 'books', label: 'Books', category: 'books', icon: CodexBookIcon },
    { id: 'furniture', label: 'Furniture', category: 'furniture', icon: CodexFurnitureIcon },
    { id: 'music', label: 'Audio', category: 'music', icon: CodexHeadphonesIcon },
    { id: 'accessories', label: 'Bags', category: 'accessories', icon: CodexBackpackIcon },
];

type DealMode = 'all' | 'rent' | 'buy';

interface CampusEssentialsSectionProps {
    listings: Listing[];
    loading: boolean;
    userHostel?: string;
    onRefresh: () => void;
    onStatusChange: (id: string, newStatus: ListingStatus) => void;
}

export default function CampusEssentialsSection({
    listings,
    loading,
    userHostel = '',
    onRefresh,
    onStatusChange,
}: CampusEssentialsSectionProps) {
    const [deal, setDeal] = useState<DealMode>('all');
    const [category, setCategory] = useState<string>('all');
    const [search, setSearch] = useState('');
    const [showListForm, setShowListForm] = useState(false);

    const durableListings = useMemo(
        () => listings.filter((l) => l.itemType === 'non-perishable'),
        [listings]
    );

    const filtered = useMemo(() => {
        const activeCat = ESSENTIALS_CATEGORIES.find((c) => c.id === category);
        const q = search.trim().toLowerCase();

        return durableListings.filter((item) => {
            if (item.status !== 'active') return false;
            if (deal === 'rent' && item.listingType !== 'rent' && item.listingType !== 'both') return false;
            if (deal === 'buy' && item.listingType !== 'sale' && item.listingType !== 'both') return false;
            if (activeCat && activeCat.category !== 'all' && item.category !== activeCat.category) return false;
            if (q) {
                const hay = `${item.title} ${item.description} ${item.sellerUniversity} ${item.category}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [durableListings, deal, category, search]);

    const hostelFiltered = useMemo(() => {
        if (!userHostel) return [];
        return filtered.filter((item) => isListingInHostel(item, userHostel));
    }, [filtered, userHostel]);

    const hasFilters = deal !== 'all' || category !== 'all' || Boolean(search);

    const reset = () => {
        setDeal('all');
        setCategory('all');
        setSearch('');
    };

    return (
        <section className={styles.section} aria-label="Campus Essentials">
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

                <Segmented
                    ariaLabel="Rent or buy"
                    value={deal}
                    onChange={setDeal}
                    className={styles.dealToggle}
                    options={[
                        { value: 'all', label: 'All' },
                        { value: 'rent', label: 'Rent' },
                        { value: 'buy', label: 'Buy' },
                    ]}
                />
            </div>

            <div className={styles.categoryStrip}>
                {ESSENTIALS_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const active = category === cat.id;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategory(cat.id)}
                            className={`${styles.catChip} ${active ? styles.catChipActive : ''}`}
                            data-codex-host=""
                        >
                            <Icon size={15} active={active} />
                            <span>{cat.label}</span>
                        </button>
                    );
                })}
            </div>

            <AnimatePresence>
                {showListForm && (
                    <motion.div
                        key="form"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                        className={styles.formWrap}
                    >
                        <SellingForm
                            defaultItemType="non-perishable"
                            defaultListingType={deal === 'buy' ? 'sale' : 'both'}
                            onSuccess={() => {
                                setShowListForm(false);
                                onRefresh();
                            }}
                            onCancel={() => setShowListForm(false)}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {!userHostel ? (
                <div className={styles.hostelSelectPrompt}>
                    <Building2 size={36} className={styles.hostelPromptIcon} />
                    <h2 className={styles.hostelPromptTitle}>Hostel Profile Required</h2>
                    <p className={styles.hostelPromptDesc}>
                        Please set your hostel details in your profile to view essentials available in your building.
                    </p>
                    <div className={styles.emptyActions}>
                        <Link href="/profile" className={styles.sellBtn}>
                            <span>Go to Profile</span>
                        </Link>
                    </div>
                </div>
            ) : loading ? (
                <div className={styles.grid}>
                    {Array.from({ length: 6 }, (_, i) => (
                        <SkeletonCard key={i} />
                    ))}
                </div>
            ) : hostelFiltered.length === 0 ? (
                <div className={styles.emptyState}>
                    <PackageSearch size={36} strokeWidth={1.5} className={styles.emptyIcon} />
                    <p className={styles.emptyTitle}>No essentials in {userHostel} yet</p>
                    <p className={styles.emptyHint}>
                        {hasFilters ? 'Try clearing your category/search filters.' : `Be the first to list an item in ${userHostel}.`}
                    </p>
                    <div className={styles.emptyActions}>
                        {hasFilters && (
                            <button type="button" onClick={reset} className={styles.ghostBtn}>
                                Clear filters
                            </button>
                        )}
                        <button type="button" onClick={() => setShowListForm(true)} className={styles.sellBtn}>
                            <Plus size={16} />
                            <span>List item</span>
                        </button>
                    </div>
                </div>
            ) : (
                <div className={styles.grid}>
                    {hostelFiltered.map((item, idx) => (
                        <ListingCard
                            key={item.id}
                            listing={item}
                            index={idx}
                            onStatusChange={onStatusChange}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}
