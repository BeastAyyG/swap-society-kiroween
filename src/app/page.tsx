'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Laptop,
  Headphones,
  BookOpen,
  PackageSearch,
  Mail,
  Copy,
} from 'lucide-react';
import ListingCard from '@/components/listing/ListingCard';
import SellingForm from '@/components/marketplace/SellingForm';
import { useAuth } from '@/components/providers/AuthProvider';
import { useTheme } from '@/components/providers/ThemeProvider';
import { CATEGORIES } from '@/lib/utils';
import { getListings } from '@/lib/listings';
import { useToast } from '@/components/ui/Toast';
import type { Listing, ItemType, ListingType, ListingStatus, Category } from '@/types';
import {
  PeaceSignSticker,
  GooglyEyesSticker,
  NeonHeartSticker,
  PixelShadesSticker,
  OrangeArrowSticker,
  StarburstBadge,
  RupeeCoinSticker,
  SwapArrowsSticker,
  TagSticker,
  DealBadgeSticker,
  PixelCatMascot,
  PigeonMascot,
} from '@/components/ui/Stickers';
import styles from './page.module.css';

export default function MarketplaceHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { enterBlackMarket } = useTheme();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  // Core Ayush Filters
  const [itemType, setItemType] = useState<ItemType | 'all'>('all'); // Perishable vs Non-Perishable
  const [listingType, setListingType] = useState<ListingType | 'all'>('all'); // Sell vs Rent
  const [selectedCategory, setSelectedCategory] = useState<Category | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Selling Form Modal / Inline Toggle
  const [showSellingForm, setShowSellingForm] = useState(false);

  // Suggestions & Feedback Mail
  const [suggestion, setSuggestion] = useState('');
  const [suggestionSent, setSuggestionSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const { showToast } = useToast();

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const items = await getListings({
        itemType: itemType === 'all' ? undefined : itemType,
        listingType: listingType === 'all' ? undefined : listingType,
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: searchQuery || undefined,
      });
      setListings(items);
    } catch (err) {
      console.error('Failed to load listings:', err);
    } finally {
      setLoading(false);
    }
  }, [itemType, listingType, selectedCategory, searchQuery]);

  useEffect(() => {
    if (authLoading) return;
    void Promise.resolve().then(() => fetchItems());
  }, [fetchItems, authLoading, user?.uid]);

  useEffect(() => {
    if (!showMobileFilters) return;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowMobileFilters(false);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showMobileFilters]);

  const handleCardStatusChange = (id: string, newStatus: ListingStatus) => {
    setListings((prev) => prev.map((item) => (item.id === id ? { ...item, status: newStatus } : item)));
  };

  const handleListingCreated = () => {
    setShowSellingForm(false);
    fetchItems();
  };

  // Counts for quick badges
  const totalCount = listings.length;
  const perishableCount = listings.filter((l) => l.itemType === 'perishable').length;
  const nonPerishableCount = listings.filter((l) => l.itemType === 'non-perishable').length;
  const rentCount = listings.filter((l) => l.listingType === 'rent' || l.listingType === 'both').length;
  const activeFilterCount = Number(selectedCategory !== 'all') + Number(listingType !== 'all');

  return (
    <div className={styles.page}>
      {/* ===== HERO SECTION ===== */}
      <section className={styles.hero}>
        <div className={`container ${styles.heroContent}`}>
          {/* Script Eyebrow */}
          <motion.div
            className={styles.eyebrow}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            welcome to campus flea market
          </motion.div>

          <motion.div
            className={styles.bmAlertBanner}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06 }}
          >
            <Link
              href="/explore?section=black-market"
              onClick={enterBlackMarket}
              className={styles.bmAlertLink}
              title="Click to open Black Market"
            >
              <span className={styles.bmAlertText}>
                <span className={styles.bmDot} aria-hidden="true" />
                Black Market opens at <strong>11:20 PM</strong>
              </span>
              <span className={styles.bmAlertBtn}>
                <span className={styles.bmBtnDesktop}>Open Black Market</span>
                <span className={styles.bmBtnMobile}>Open</span>
                <ArrowRight size={13} className={styles.bmArrow} />
              </span>
            </Link>
          </motion.div>

          {/* Floating corner badges */}
          <div className={styles.heroStamp}>
            <StarburstBadge top="Campus" bottom="ONLY" size={84} />
          </div>
          <motion.div
            className={styles.heroDeal}
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: -8 }}
            transition={{ delay: 0.5, type: 'spring', stiffness: 200 }}
          >
            <DealBadgeSticker top="CAMPUS" bottom="DEALS" />
          </motion.div>

          {/* Giant Inktrap Headline with Overlapping Real Stickers */}
          <div className={styles.heroTitleWrapper}>
            {/* Peace Sign Sticker (top-left) */}
            <motion.div
              className={styles.stickerPeace}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: -14 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            >
              <PeaceSignSticker />
            </motion.div>

            {/* Googly Eyes Sticker (top-right) */}
            <motion.div
              className={styles.stickerEyes}
              initial={{ scale: 0, rotate: 30 }}
              animate={{ scale: 1, rotate: 12 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 200 }}
            >
              <GooglyEyesSticker />
            </motion.div>

            <motion.h1
              className={styles.heroTitle}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              BUY, SELL & RENT
              <br />
              ON CAMPUS.
            </motion.h1>

            {/* Neon Heart Sticker (bottom-left) */}
            <motion.div
              className={styles.stickerHeart}
              initial={{ scale: 0 }}
              animate={{ scale: 1, rotate: -9 }}
              transition={{ delay: 0.35, type: 'spring' }}
            >
              <NeonHeartSticker />
            </motion.div>

            {/* Rent / Buy Tag (bottom-center) */}
            <motion.div
              className={styles.stickerTag}
              initial={{ scale: 0 }}
              animate={{ scale: 1, rotate: 5 }}
              transition={{ delay: 0.45, type: 'spring' }}
            >
              <TagSticker text="RENT · BUY" />
            </motion.div>

            {/* Pixel Shades Sticker (bottom-right) */}
            <motion.div
              className={styles.stickerShades}
              initial={{ scale: 0 }}
              animate={{ scale: 1, rotate: 6 }}
              transition={{ delay: 0.4, type: 'spring' }}
            >
              <PixelShadesSticker />
            </motion.div>
          </div>

          {/* Subtitle flanked by stickers */}
          <motion.div
            className={styles.heroSubWrapper}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
          >
            <div className={styles.stickerCoin}>
              <RupeeCoinSticker />
            </div>
            <p className={styles.heroSub}>
              Buy fresh snacks, rent gear, and trade pre-loved essentials directly with fellow students on campus.
            </p>
            <div className={styles.stickerSwap}>
              <SwapArrowsSticker />
            </div>
          </motion.div>

          {/* Bouncing Arrow Sticker */}
          <div className={styles.arrowWrapper}>
            <OrangeArrowSticker width={55} />
          </div>

          {/* Hero CTAs */}
          <motion.div
            className={styles.heroCTA}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <a href="#marketplace" className="btn btn-primary btn-lg">
              Explore Marketplace
              <ArrowRight size={20} />
            </a>
            <button
              onClick={() => {
                setShowSellingForm(true);
                const el = document.getElementById('selling-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="btn btn-secondary btn-lg"
            >
              + Sell or Rent an Item
            </button>
          </motion.div>

          {/* Stats Bar */}
          <motion.div
            className={styles.heroStats}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <div className={styles.stat}>
              <span className={styles.statNum}>{totalCount}</span>
              <span className={styles.statLabel}>Live Listings</span>
            </div>
            <div className={styles.statDivider} />
            <div className={styles.stat}>
              <span className={styles.statNum}>0%</span>
              <span className={styles.statLabel}>Commission Fee</span>
            </div>
            <div className={styles.statDivider} />
            <div className={styles.stat}>
              <span className={styles.statNum}>Same Hostel</span>
              <span className={styles.statLabel}>Buy &amp; Chat</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===== INFINITE MARQUEE TICKER ===== */}
      <section className={styles.tickerSection}>
        <div className={styles.tickerTrack}>
          {[...Array(2)].map((_, i) => (
            <div key={i} className={styles.tickerTrack}>
              <div className={styles.tickerItem}>
                <span>FRESH FOOD &amp; DAILY ESSENTIALS</span>
                <span className={styles.tickerDot}>✦</span>
                <PixelCatMascot size={36} />
                <span className={styles.tickerDot}>✦</span>
                <span>NO BROKERS</span>
                <span className={styles.tickerDot}>✦</span>
                <span>EDU.IN EMAIL REQUIRED</span>
                <span className={styles.tickerDot}>✦</span>
                <span>BUY OR RENT ON CAMPUS</span>
                <span className={styles.tickerDot}>✦</span>
                <span>SWAPSOCIETY</span>
                <span className={styles.tickerDot}>✦</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== MAIN MARKETPLACE HUB ===== */}
      <section id="marketplace" className={styles.marketplaceSection}>
        <div className="container">
          {/* 1. SEARCH INPUT */}
          <div className={styles.searchWrap}>
            <Search size={18} className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Search food, tech, books, gear..."
              className={styles.searchInput}
              aria-label="Search campus items"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className={styles.clearBtn}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className={styles.mobileFilterBar}>
            <div className={styles.mobileBrowseTabs} role="group" aria-label="Browse items">
              <button
                type="button"
                onClick={() => setItemType('all')}
                className={`${styles.mobileBrowseTab} ${itemType === 'all' ? styles.mobileBrowseTabActive : ''}`}
                aria-pressed={itemType === 'all'}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setItemType('perishable')}
                className={`${styles.mobileBrowseTab} ${itemType === 'perishable' ? styles.mobileBrowseTabActive : ''}`}
                aria-pressed={itemType === 'perishable'}
              >
                Food
              </button>
              <button
                type="button"
                onClick={() => setItemType('non-perishable')}
                className={`${styles.mobileBrowseTab} ${itemType === 'non-perishable' ? styles.mobileBrowseTabActive : ''}`}
                aria-pressed={itemType === 'non-perishable'}
              >
                Gear
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowMobileFilters(true)}
              className={`${styles.mobileFilterButton} ${activeFilterCount > 0 ? styles.mobileFilterButtonActive : ''}`}
              aria-expanded={showMobileFilters}
              aria-haspopup="dialog"
            >
              <SlidersHorizontal size={16} />
              <span>Filters</span>
              {activeFilterCount > 0 && <span className={styles.mobileFilterCount}>{activeFilterCount}</span>}
            </button>
          </div>

          <div className={styles.desktopFilters}>
            <div className={styles.classificationTabs}>
              <button
                type="button"
                onClick={() => setItemType('all')}
                className={`${styles.classificationTab} ${
                  itemType === 'all' ? styles.classificationTabActive : ''
                }`}
              >
                All Items ({totalCount})
              </button>

              <button
                type="button"
                onClick={() => setItemType('perishable')}
                className={`${styles.classificationTab} ${
                  itemType === 'perishable' ? styles.classificationTabActivePerishable : ''
                }`}
              >
                Food &amp; Perishables ({perishableCount})
              </button>

              <button
                type="button"
                onClick={() => setItemType('non-perishable')}
                className={`${styles.classificationTab} ${
                  itemType === 'non-perishable' ? styles.classificationTabActiveNonPerishable : ''
                }`}
              >
                Gear &amp; Tech ({nonPerishableCount})
              </button>
            </div>

            <div className={styles.categoryPills}>
              <button
                className={`${styles.catPill} ${selectedCategory === 'all' ? styles.catPillActive : ''}`}
                onClick={() => setSelectedCategory('all')}
              >
                All Categories
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  className={`${styles.catPill} ${selectedCategory === cat.id ? styles.catPillActive : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className={styles.subFilterBar}>
              <div className={styles.filterPillGroup}>
                <button
                  type="button"
                  onClick={() => setListingType('all')}
                  className={`${styles.filterPill} ${listingType === 'all' ? styles.filterPillActive : ''}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setListingType('sale')}
                  className={`${styles.filterPill} ${listingType === 'sale' ? styles.filterPillActive : ''}`}
                >
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => setListingType('rent')}
                  className={`${styles.filterPill} ${listingType === 'rent' ? styles.filterPillActive : ''}`}
                >
                  Rent ({rentCount})
                </button>
              </div>
            </div>
          </div>

          <AnimatePresence>
            {showMobileFilters && (
              <motion.div
                className={styles.filterSheetOverlay}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowMobileFilters(false)}
              >
                <motion.div
                  className={styles.filterSheet}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="mobile-filters-title"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className={styles.sheetHandle} />
                  <div className={styles.sheetHeader}>
                    <div>
                      <p className={styles.sheetEyebrow}>Refine results</p>
                      <h2 id="mobile-filters-title">Filters</h2>
                    </div>
                    <button
                      type="button"
                      className={styles.sheetClose}
                      onClick={() => setShowMobileFilters(false)}
                      aria-label="Close filters"
                      autoFocus
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className={styles.sheetGroup}>
                    <h3 className={styles.sheetGroupTitle}>Category</h3>
                    <div className={styles.sheetCategoryGrid}>
                      <button
                        type="button"
                        className={`${styles.sheetCategory} ${selectedCategory === 'all' ? styles.sheetCategoryActive : ''}`}
                        onClick={() => setSelectedCategory('all')}
                        aria-pressed={selectedCategory === 'all'}
                      >
                        All categories
                        {selectedCategory === 'all' && <Check size={15} />}
                      </button>
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          className={`${styles.sheetCategory} ${selectedCategory === cat.id ? styles.sheetCategoryActive : ''}`}
                          onClick={() => setSelectedCategory(cat.id)}
                          aria-pressed={selectedCategory === cat.id}
                        >
                          {cat.label}
                          {selectedCategory === cat.id && <Check size={15} />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.sheetGroup}>
                    <h3 className={styles.sheetGroupTitle}>Listing type</h3>
                    <div className={styles.sheetTypeOptions}>
                      {([
                        { value: 'all', label: 'All' },
                        { value: 'sale', label: 'Buy' },
                        { value: 'rent', label: 'Rent' },
                      ] as const).map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`${styles.sheetTypeOption} ${listingType === option.value ? styles.sheetTypeOptionActive : ''}`}
                          onClick={() => setListingType(option.value)}
                          aria-pressed={listingType === option.value}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.sheetFooter}>
                    <button
                      type="button"
                      className={styles.sheetReset}
                      onClick={() => {
                        setItemType('all');
                        setSelectedCategory('all');
                        setListingType('all');
                      }}
                    >
                      Reset
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => setShowMobileFilters(false)}>
                      Show {listings.length} {listings.length === 1 ? 'item' : 'items'}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 5. SECTION HEADER ROW */}
          <div className={styles.sectionHeaderRow}>
            <div>
              <h2 className={styles.sectionH2}>
                {itemType === 'perishable'
                  ? 'Fresh Food & Snacks'
                  : itemType === 'non-perishable'
                  ? 'Dorm Gear & Tech'
                  : 'Campus Marketplace'}
              </h2>
              <p className={styles.sectionSub}>
                {loading
                  ? 'Loading items...'
                  : `Showing ${listings.length} item${listings.length === 1 ? '' : 's'} across all hostels. Same-hostel students can buy or chat.`}
              </p>
            </div>

            <button
              onClick={() => setShowSellingForm(!showSellingForm)}
              className="btn btn-primary"
            >
              <Plus size={16} />
              <span>{showSellingForm ? 'Close Form' : 'List an Item'}</span>
            </button>
          </div>

          {/* INLINE SELLING FORM (Toggled by user) */}
          <AnimatePresence>
            {showSellingForm && (
              <motion.div
                id="selling-section"
                initial={{ opacity: 0, y: -20, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -20, height: 0 }}
                transition={{ duration: 0.35 }}
                className={styles.sellingFormWrapper}
              >
                <SellingForm
                  onSuccess={handleListingCreated}
                  onCancel={() => setShowSellingForm(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Cards Grid */}
          {listings.length === 0 ? (
            <div className={styles.emptyState}>
              <PackageSearch size={40} className={styles.emptyIcon} />
              <h3 className={styles.emptyTitle}>No items listed yet</h3>
              <p className={styles.emptySub}>
                {totalCount === 0
                  ? 'Be the first on campus to post food, books, electronics, or rental gear.'
                  : 'Try adjusting your category or search query.'}
              </p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setShowSellingForm(true)}
                  className="btn btn-primary"
                >
                  <Plus size={16} />
                  <span>List an Item</span>
                </button>
                {totalCount > 0 && (
                  <button
                    onClick={() => {
                      setItemType('all');
                      setListingType('all');
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className="btn btn-outline-dark"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className={styles.listingGrid}>
              {listings.map((item, i) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  index={i}
                  onStatusChange={handleCardStatusChange}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ===== DEDICATED RENT SECTION ===== */}
      <section className={styles.rentShowcaseSection}>
        <div className="container">
          <div className={styles.rentHeader}>
            <div className={styles.badgeRow}>
              <span className="chip chip-lime">CAMPUS ESSENTIALS</span>
              <span className={styles.rentSubBadge}>Rent or buy the things you need on campus.</span>
            </div>
            <h2 className={styles.rentTitle}>
              RENT OR BUY CAMPUS GEAR
            </h2>
            <p className={styles.rentDesc}>
              Durable laptops, bicycles, calculators, study tables, headphones, and semester textbooks shared directly between students.
            </p>
            <div style={{ marginTop: '16px' }}>
              <Link href="/explore?section=campus-essentials" className="btn btn-primary">
                <span>Open Campus Essentials</span>
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>

          <div className={styles.rentFeaturesGrid}>
            <div className={styles.rentFeatureCard}>
              <div className={styles.rentCardIconWrap}>
                <Laptop size={24} />
              </div>
              <h3 className={styles.rentCardTitle}>Laptops &amp; Calculators</h3>
              <p className={styles.rentCardText}>
                Rent scientific calculators, laptops, and accessories for exam weeks or buy pre-owned tech.
              </p>
              <span className={styles.rentRate}>Rent or Buy</span>
            </div>

            <div className={styles.rentFeatureCard}>
              <div className={styles.rentCardIconWrap}>
                <Headphones size={24} />
              </div>
              <h3 className={styles.rentCardTitle}>Audio, Cameras &amp; Sports</h3>
              <p className={styles.rentCardText}>
                Bicycles, speakers, cameras, and sports gear available for weekend trips or semester use.
              </p>
              <span className={styles.rentRate}>Flexible Rates</span>
            </div>

            <div className={styles.rentFeatureCard}>
              <div className={styles.rentCardIconWrap}>
                <BookOpen size={24} />
              </div>
              <h3 className={styles.rentCardTitle}>Furniture &amp; Textbooks</h3>
              <p className={styles.rentCardText}>
                Study tables, chairs, lamps, and semester textbooks handed over directly on campus.
              </p>
              <span className={styles.rentRate}>Direct Handover</span>
            </div>
          </div>
        </div>
      </section>

      {/* ===== SUGGESTIONS & FEEDBACK MAIL SECTION (TEAL BG #03AA82) ===== */}
      <section className={styles.emailSection}>
        <div className="container">
          <div className={styles.pigeonWrap}>
            <PigeonMascot width={130} />
          </div>

          <h2 className={styles.emailH2}>
            GOT SUGGESTIONS FOR US?
          </h2>
          <p className={styles.emailSub}>
            Tell us what changes or new features you want in our website. Write your idea below or mail us directly.
          </p>

          {suggestionSent ? (
            <div className={styles.suggestionSuccessBox}>
              <span>Opening your mail app! Thank you for helping us improve.</span>
              <button
                type="button"
                className={styles.suggestionResetBtn}
                onClick={() => {
                  setSuggestionSent(false);
                  setSuggestion('');
                }}
              >
                Write another
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = suggestion.trim();
                if (!trimmed) {
                  showToast('Write what change or suggestion you want first', 'info');
                  return;
                }
                const subject = encodeURIComponent('Website Suggestion for SwapSociety');
                const body = encodeURIComponent(
                  `Hi SwapSociety Team,\n\nHere is my suggestion / change request for the website:\n\n${trimmed}\n`
                );
                window.location.href = `mailto:swap.society.official@gmail.com?subject=${subject}&body=${body}`;
                setSuggestionSent(true);
                showToast('Opening your mail app to send suggestion', 'success');
              }}
              className={styles.emailForm}
            >
              <input
                type="text"
                placeholder="Write your suggestion..."
                className={styles.emailInput}
                value={suggestion}
                onChange={(e) => setSuggestion(e.target.value)}
                aria-label="Write your suggestion for SwapSociety"
                required
              />
              <button type="submit" className={styles.emailSubmitBtn} aria-label="Send suggestion email">
                <ArrowRight size={20} />
              </button>
            </form>
          )}

          <div className={styles.emailDirectRow}>
            <a
              href="mailto:swap.society.official@gmail.com?subject=Website%20Suggestion%20for%20SwapSociety"
              className={styles.emailMailChip}
              data-no-translate="true"
            >
              <Mail size={15} />
              <span>swap.society.official@gmail.com</span>
            </a>
            <button
              type="button"
              className={styles.emailCopyBtn}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText('swap.society.official@gmail.com');
                  setCopiedEmail(true);
                  showToast('Email address copied', 'success');
                  setTimeout(() => setCopiedEmail(false), 2500);
                } catch {
                  showToast('Mail us at swap.society.official@gmail.com', 'info');
                }
              }}
              aria-label="Copy official email address"
            >
              {copiedEmail ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
