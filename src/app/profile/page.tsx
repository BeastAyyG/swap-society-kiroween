'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    User,
    Mail,
    GraduationCap,
    Calendar,
    Star,
    Package,
    Heart,
    Edit3,
    Save,
    LogOut,
    Loader2,
    Camera,
    Building2,
    DoorOpen,
    Phone,
    MessageCircle,
    HandCoins,
    Plus,
    ChevronRight,
    Download,
    ShieldOff,
    Trash2,
    BellOff,
    BadgeCheck,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import ProtectedRoute from '@/components/providers/ProtectedRoute';
import { getUserListings, fileToCompressedDataUrl, unsubscribeFromDrops } from '@/lib/listings';
import { LEGAL_VERSION } from '@/lib/legal';
import {
    deleteAccountAndLocalData,
    exportUserDataBundle,
    withdrawConsentRecord,
} from '@/lib/dpdp';
import { getWishlistListings } from '@/lib/wishlist';
import { getDerivedRating } from '@/lib/reviews';
import { getAnalyticsConsent } from '@/lib/consent';
import { setAnalyticsPreference } from '@/lib/analytics';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { formatPrice, getListingImage, DEFAULT_CATEGORY_IMAGES, HOSTEL_SUGGESTIONS, normalizeIndianPhone, isValidIndianPhone } from '@/lib/utils';
import type { Listing } from '@/types';
import styles from './page.module.css';

async function uploadUserAvatar(uid: string, file: File): Promise<string | null> {
    if (!storage) return null;
    try {
        const storageRef = ref(storage, `users/${uid}/avatar_${Date.now()}`);
        const snapshot = await uploadBytes(storageRef, file);
        return await getDownloadURL(snapshot.ref);
    } catch (err) {
        console.warn('Storage upload error, using compressed local avatar:', err);
        return null;
    }
}

function ProfileContent() {
    const { user, profile, logOut, updateLocalProfile } = useAuth();
    const { showToast } = useToast();
    const router = useRouter();
    const searchParams = useSearchParams();
    const mandatoryParam = searchParams.get('mandatory') === '1';

    const hasResidence = Boolean(profile?.hostel?.trim() && profile?.roomNumber?.trim());
    const [editOverride, setEditOverride] = useState<boolean | null>(null);
    const editing = editOverride ?? (!hasResidence || mandatoryParam);
    const setEditing = (next: boolean) => setEditOverride(next);
    const [saving, setSaving] = useState(false);

    const [draftName, setEditName] = useState<string | null>(null);
    const [draftUniversity, setEditUniversity] = useState<string | null>(null);
    const [draftHostel, setEditHostel] = useState<string | null>(null);
    const [draftRoomNumber, setEditRoomNumber] = useState<string | null>(null);
    const [draftPhone, setEditPhone] = useState<string | null>(null);
    const [draftDepartment, setEditDepartment] = useState<string | null>(null);
    const [draftYear, setEditYear] = useState<string | null>(null);
    const [draftBio, setEditBio] = useState<string | null>(null);

    const editName = draftName ?? (profile?.name || user?.displayName || '');
    const editUniversity = draftUniversity ?? (profile?.university || 'Campus Member');
    const editHostel = draftHostel ?? (profile?.hostel || '');
    const editRoomNumber = draftRoomNumber ?? (profile?.roomNumber || '');
    const editPhone = draftPhone ?? normalizeIndianPhone(profile?.phone || '');
    const editDepartment = draftDepartment ?? (profile?.department || '');
    const editYear = draftYear ?? (profile?.year || '');
    const editBio = draftBio ?? (profile?.bio || '');

    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [userListings, setUserListings] = useState<Listing[]>([]);
    const [wishlistCount, setWishlistCount] = useState(0);
    const [derivedRating, setDerivedRating] = useState<{ rating: number; totalReviews: number }>({
        rating: 0,
        totalReviews: 0,
    });
    // Optional usage analytics (PostHog). Off by default; as easy to
    // withdraw as to give.
    const [analyticsOn, setAnalyticsOn] = useState(false);
    const [analyticsBusy, setAnalyticsBusy] = useState(false);

    useEffect(() => {
        if (!user) return;
        let active = true;
        getAnalyticsConsent(user.uid)
            .then((v) => {
                if (active) setAnalyticsOn(v);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [user]);

    const handleAnalyticsToggle = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!user) return;
        const next = e.target.checked;
        setAnalyticsBusy(true);
        try {
            const ok = await setAnalyticsPreference(user.uid, next);
            if (ok) {
                setAnalyticsOn(next);
                showToast(
                    next
                        ? 'Analytics turned on. Thanks for helping improve SwapSociety.'
                        : 'Analytics turned off.',
                    'success'
                );
            } else {
                showToast('Could not save the analytics preference. Try again.', 'error');
            }
        } finally {
            setAnalyticsBusy(false);
        }
    };

    useEffect(() => {
        if (!user) return;
        let active = true;
        getUserListings(user.uid)
            .then((res) => {
                if (active) setUserListings(res);
            })
            .catch(() => {});
        getWishlistListings(user.uid)
            .then((w) => {
                if (active) setWishlistCount(w.length);
            })
            .catch(() => {});
        getDerivedRating(user.uid)
            .then((r) => {
                if (active) setDerivedRating(r);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [user]);

    const resetDrafts = () => {
        setEditName(null);
        setEditUniversity(null);
        setEditHostel(null);
        setEditRoomNumber(null);
        setEditPhone(null);
        setEditDepartment(null);
        setEditYear(null);
        setEditBio(null);
        setFile(null);
        setPreviewUrl(null);
    };

    const openEditor = () => {
        resetDrafts();
        setEditing(true);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const selected = e.target.files[0];
            setFile(selected);
            try {
                const compressed = await fileToCompressedDataUrl(selected, 320);
                setPreviewUrl(compressed);
            } catch {
                setPreviewUrl(URL.createObjectURL(selected));
            }
        }
    };

    const displayName = profile?.name || user?.displayName || 'User';
    const primaryName = displayName.split('|')[0].trim() || displayName;
    const registrationId = displayName.includes('|')
        ? displayName.slice(displayName.indexOf('|') + 1).trim()
        : '';
    const profilePhone = normalizeIndianPhone(profile?.phone || '');

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;

        if (!editHostel.trim()) {
            showToast('Hostel name is mandatory. Please select your hostel.', 'error');
            return;
        }
        if (!editRoomNumber.trim()) {
            showToast('Room number is mandatory. Please enter your room number.', 'error');
            return;
        }
        const normalizedPhone = normalizeIndianPhone(editPhone);
        if (editPhone.trim() && !isValidIndianPhone(normalizedPhone)) {
            showToast('Enter a valid 10-digit Indian WhatsApp number.', 'error');
            return;
        }

        setSaving(true);
        try {
            let photoURL = previewUrl && !previewUrl.startsWith('blob:') ? previewUrl : profile?.avatar;

            if (file) {
                const uploadedUrl = await uploadUserAvatar(user.uid, file);
                if (uploadedUrl) {
                    photoURL = uploadedUrl;
                }
            }

            const payload = {
                name: editName.trim() || displayName,
                email: profile?.email || user.email || '',
                university: editUniversity.trim() || 'Campus Member',
                hostel: editHostel.trim(),
                roomNumber: editRoomNumber.trim(),
                phone: normalizedPhone,
                department: editDepartment.trim(),
                year: editYear.trim(),
                bio: editBio.trim(),
                ...(photoURL && { avatar: photoURL }),
            };

            if (db) {
                await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
                // Spark-only: there is no mirrorPublicProfile trigger on
                // Spark, so the public profile is written by the owner at
                // save time. The rules allow only name/avatar/university in
                // publicProfiles/{uid} — no rating, no contact details — and
                // require university == 'Campus Member'. A failure here
                // (e.g. rules not yet deployed) must not block the save.
                try {
                    await setDoc(doc(db, 'publicProfiles', user.uid), {
                        name: payload.name,
                        avatar: payload.avatar || '',
                        university: 'Campus Member',
                    });
                } catch (err) {
                    console.warn('Could not update public profile:', err);
                }
            }

            if (payload.phone) {
                try {
                    localStorage.setItem('swapsociety_buyer_phone', payload.phone);
                } catch {
                    // ignore
                }
            }

            if (updateLocalProfile) {
                updateLocalProfile(payload);
            }

            showToast('Profile updated!', 'success');
            resetDrafts();
            setEditing(false);
            if (!hasResidence || mandatoryParam) {
                router.push('/explore');
            }
        } catch (err) {
            console.error('Could not save profile:', err);
            const code = (err as { code?: string })?.code;
            showToast(
                code === 'permission-denied'
                    ? 'Profile save blocked by Firestore permissions. Ensure your campus account is signed in and rules are deployed.'
                    : 'Failed to save changes',
                'error'
            );
        } finally {
            setSaving(false);
        }
    };

    const handleLogout = async () => {
        await logOut();
    };

    const avatarUrl = previewUrl || profile?.avatar || user?.photoURL || '';
    const memberSince = profile?.createdAt
        ? new Date(profile.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'Recently';

    return (
        <div className={styles.page}>
            <div className="container">
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    {/* Profile Header Card */}
                    <div className={styles.headerCard}>
                        <div className={styles.headerBg} aria-hidden="true">
                            <span className={styles.headerOrbOne} />
                            <span className={styles.headerOrbTwo} />
                        </div>
                        <div className={styles.headerContent}>
                            <div className={styles.avatarSection}>
                                {avatarUrl ? (
                                    <Image
                                        src={avatarUrl}
                                        alt={displayName}
                                        width={96}
                                        height={96}
                                        className={styles.avatar}
                                        unoptimized
                                    />
                                ) : (
                                    <div className={styles.avatarFallback}>
                                        {displayName.charAt(0).toUpperCase()}
                                    </div>
                                )}
                                {editing && (
                                    <label className={styles.avatarUpload} title="Change profile photo">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleFileChange}
                                            style={{ display: 'none' }}
                                        />
                                        <span className={styles.uploadOverlay}>
                                            <Camera size={16} />
                                        </span>
                                    </label>
                                )}
                            </div>

                            <div className={styles.userInfo}>
                                <div className={styles.profileEyebrow}>
                                    <BadgeCheck size={13} />
                                    <span>Campus seller profile</span>
                                </div>
                                <div className={styles.nameRow}>
                                    <h1 className={styles.name}>{primaryName}</h1>
                                    {registrationId && (
                                        <span className={styles.registrationBadge}>{registrationId}</span>
                                    )}
                                </div>
                                <div className={styles.metaPills}>
                                    <span className={styles.metaItem}>
                                        <Mail size={13} /> {user?.email || profile?.email}
                                    </span>
                                    <span className={styles.metaItem}>
                                        <Calendar size={13} /> Member since {memberSince}
                                    </span>
                                </div>
                                <div className={styles.residenceRow}>
                                    {hasResidence ? (
                                        <button
                                            type="button"
                                            onClick={openEditor}
                                            className={styles.hostelBadge}
                                            title="Change hostel & room number"
                                        >
                                            <Building2 size={13} />
                                            <span>
                                                {profile?.hostel || 'Hostel'}
                                                {profile?.roomNumber ? ` · Room ${profile.roomNumber}` : ''}
                                            </span>
                                            <Edit3 size={11} aria-hidden="true" />
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={openEditor}
                                            className={styles.addHostelBtn}
                                        >
                                            <Building2 size={13} />
                                            <span>+ Add Hostel &amp; Room Number</span>
                                        </button>
                                    )}
                                    {(profile?.department || profile?.year) && (
                                        <span className={styles.deptBadge}>
                                            <GraduationCap size={13} />
                                            <span>
                                                {profile.department}
                                                {profile.department && profile.year ? ' · ' : ''}
                                                {profile.year}
                                            </span>
                                        </span>
                                    )}
                                    {profilePhone && (
                                        <span className={styles.phoneBadge}>
                                            <MessageCircle size={13} />
                                            <span>WhatsApp · +91 {profilePhone}</span>
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className={styles.headerActions}>
                                {hasResidence && (
                                    <button
                                        type="button"
                                        className={styles.editBtn}
                                        onClick={() => (editing ? setEditing(false) : openEditor())}
                                    >
                                        <Edit3 size={15} />
                                        <span>{editing ? 'Cancel' : 'Edit Profile'}</span>
                                    </button>
                                )}
                                <Link href="/listing/create" className={styles.sellBtn}>
                                    <Plus size={15} />
                                    <span>Sell / Rent</span>
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Stats Row */}
                    <div className={styles.statsGrid}>
                        <Link href="/my-listings" className={styles.statCard}>
                            <Package size={20} className={styles.statIcon} />
                            <span className={styles.statValue}>{userListings.length}</span>
                            <span className={styles.statLabel}>My Listings</span>
                        </Link>
                        <div className={styles.statCard}>
                            <Star size={20} className={styles.statIcon} />
                            {/* Derived at read time from /reviews (Spark-only) */}
                            <span className={styles.statValue}>
                                {derivedRating.rating.toFixed(1)}
                            </span>
                            <span className={styles.statLabel}>
                                Seller Rating ({derivedRating.totalReviews})
                            </span>
                        </div>
                        <Link href="/wishlist" className={styles.statCard}>
                            <Heart size={20} className={styles.statIcon} />
                            <span className={styles.statValue}>{wishlistCount}</span>
                            <span className={styles.statLabel}>Wishlist</span>
                        </Link>
                    </div>

                    {/* Edit Profile Form */}
                    {editing && (
                        <motion.form
                            onSubmit={handleSave}
                            className={styles.editCard}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                        >
                            {(!hasResidence || mandatoryParam) && (
                                <div className={styles.mandatoryBanner}>
                                    <Building2 size={22} className={styles.mandatoryIcon} />
                                    <div>
                                        <div className={styles.mandatoryTitle}>Hostel &amp; Room Number are Mandatory</div>
                                        <p className={styles.mandatorySub}>
                                            Every Campus student must enter their hostel name and room number to explore, buy, or rent items on campus.
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className={styles.editHeader}>
                                <h2 className={styles.sectionTitle}>Edit Profile &amp; Hostel Details</h2>
                                <p className={styles.sectionSub}>
                                    Your hostel and room number help fellow students coordinate campus pickups faster.
                                </p>
                            </div>

                            <div className={styles.formGrid}>
                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-name" className={styles.label}>
                                        <User size={14} /> Display Name
                                    </label>
                                    <input
                                        id="prof-name"
                                        type="text"
                                        className={styles.input}
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        placeholder="Your full name"
                                    />
                                </div>

                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-uni" className={styles.label}>
                                        <GraduationCap size={14} /> University
                                    </label>
                                    <input
                                        id="prof-uni"
                                        type="text"
                                        className={styles.input}
                                        value={editUniversity}
                                        onChange={(e) => setEditUniversity(e.target.value)}
                                        placeholder="Your university"
                                    />
                                </div>

                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-hostel" className={styles.label}>
                                        <Building2 size={14} /> Hostel Name <span className={styles.required}>*</span>
                                    </label>
                                    <select
                                        id="prof-hostel"
                                        className={styles.input}
                                        value={editHostel}
                                        onChange={(e) => setEditHostel(e.target.value)}
                                        required
                                    >
                                        <option value="">Select your hostel...</option>
                                        {HOSTEL_SUGGESTIONS.map((h) => (
                                            <option key={h} value={h}>
                                                {h}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-room" className={styles.label}>
                                        <DoorOpen size={14} /> Room Number <span className={styles.required}>*</span>
                                    </label>
                                    <input
                                        id="prof-room"
                                        type="text"
                                        className={styles.input}
                                        value={editRoomNumber}
                                        onChange={(e) => setEditRoomNumber(e.target.value)}
                                        placeholder="e.g. B-412 or 304"
                                        required
                                    />
                                </div>

                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-phone" className={styles.label}>
                                        <Phone size={14} /> Mobile / WhatsApp Number
                                    </label>
                                    <div className={styles.phoneInputWrap}>
                                        <span className={styles.phonePrefix}>+91</span>
                                        <input
                                            id="prof-phone"
                                            type="tel"
                                            inputMode="numeric"
                                            autoComplete="tel-national"
                                            maxLength={15}
                                            className={styles.input}
                                            value={editPhone}
                                            onChange={(e) => setEditPhone(normalizeIndianPhone(e.target.value).slice(0, 10))}
                                            placeholder="10-digit mobile number"
                                            aria-describedby="prof-phone-hint"
                                        />
                                    </div>
                                    <span id="prof-phone-hint" className={styles.fieldHint}>
                                        Buyers use this number for WhatsApp enquiries about your listings.
                                    </span>
                                </div>

                                <div className={styles.fieldGroup}>
                                    <label htmlFor="prof-dept" className={styles.label}>
                                        <GraduationCap size={14} /> Department &amp; Batch
                                    </label>
                                    <div className={styles.twoInline}>
                                        <input
                                            id="prof-dept"
                                            type="text"
                                            className={styles.input}
                                            value={editDepartment}
                                            onChange={(e) => setEditDepartment(e.target.value)}
                                            placeholder="e.g. CSE"
                                        />
                                        <input
                                            type="text"
                                            aria-label="Batch year"
                                            className={styles.input}
                                            value={editYear}
                                            onChange={(e) => setEditYear(e.target.value)}
                                            placeholder="e.g. 2028"
                                        />
                                    </div>
                                </div>

                                <div className={`${styles.fieldGroup} ${styles.fullWidth}`}>
                                    <label htmlFor="prof-bio" className={styles.label}>
                                        <Edit3 size={14} /> Bio
                                    </label>
                                    <textarea
                                        id="prof-bio"
                                        className={styles.textarea}
                                        value={editBio}
                                        onChange={(e) => setEditBio(e.target.value)}
                                        placeholder="Tell fellow students what you sell, rent, or study..."
                                        rows={3}
                                    />
                                </div>
                            </div>

                            <div className={styles.formActions}>
                                <button
                                    type="submit"
                                    className={styles.saveBtn}
                                    disabled={saving}
                                >
                                    {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                                </button>
                                {hasResidence && (
                                    <button
                                        type="button"
                                        className={styles.cancelBtn}
                                        onClick={() => setEditing(false)}
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </motion.form>
                    )}

                    {/* Campus Residence & Contact Summary */}
                    <div className={styles.detailsGrid}>
                        <div className={styles.infoCard}>
                            <div className={styles.infoCardHeader}>
                                <h2 className={styles.cardHeading}>Campus Location &amp; Contact</h2>
                                <button type="button" onClick={openEditor} className={styles.inlineEditBtn}>
                                    Edit
                                </button>
                            </div>
                            <div className={styles.detailRows}>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>
                                        <Building2 size={14} /> Hostel
                                    </span>
                                    <span className={styles.detailValue}>
                                        {profile?.hostel || <em className={styles.notSet}>Not added</em>}
                                    </span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>
                                        <DoorOpen size={14} /> Room Number
                                    </span>
                                    <span className={styles.detailValue}>
                                        {profile?.roomNumber || <em className={styles.notSet}>Not added</em>}
                                    </span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>
                                        <Phone size={14} /> WhatsApp
                                    </span>
                                    <span className={styles.detailValue}>
                                        {profilePhone ? `+91 ${profilePhone}` : <em className={styles.notSet}>Not added</em>}
                                    </span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>
                                        <GraduationCap size={14} /> Campus
                                    </span>
                                    <span className={styles.detailValue}>
                                        {profile?.university || 'Campus Member'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Quick Shortcuts */}
                        <div className={styles.infoCard}>
                            <div className={styles.infoCardHeader}>
                                <h2 className={styles.cardHeading}>Marketplace Shortcuts</h2>
                            </div>
                            <div className={styles.shortcutList}>
                                <Link href="/my-listings" className={styles.shortcutItem}>
                                    <div className={styles.shortcutLeft}>
                                        <Package size={16} className={styles.statIcon} />
                                        <span>My Listings &amp; Bids</span>
                                    </div>
                                    <div className={styles.shortcutRight}>
                                        <span className={styles.countPill}>{userListings.length}</span>
                                        <ChevronRight size={15} />
                                    </div>
                                </Link>
                                <Link href="/offers" className={styles.shortcutItem}>
                                    <div className={styles.shortcutLeft}>
                                        <HandCoins size={16} className={styles.statIcon} />
                                        <span>Offers &amp; Rentals</span>
                                    </div>
                                    <ChevronRight size={15} />
                                </Link>
                                <Link href="/messages" className={styles.shortcutItem}>
                                    <div className={styles.shortcutLeft}>
                                        <MessageCircle size={16} className={styles.statIcon} />
                                        <span>Messages</span>
                                    </div>
                                    <ChevronRight size={15} />
                                </Link>
                                <Link href="/wishlist" className={styles.shortcutItem}>
                                    <div className={styles.shortcutLeft}>
                                        <Heart size={16} className={styles.statIcon} />
                                        <span>Saved Wishlist</span>
                                    </div>
                                    <div className={styles.shortcutRight}>
                                        <span className={styles.countPill}>{wishlistCount}</span>
                                        <ChevronRight size={15} />
                                    </div>
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Recent Listings Preview */}
                    {userListings.length > 0 && (
                        <div className={styles.infoCard} style={{ marginBottom: '20px' }}>
                            <div className={styles.infoCardHeader}>
                                <h2 className={styles.cardHeading}>Your Active Listings</h2>
                                <Link href="/my-listings" className={styles.inlineEditBtn}>
                                    Manage All
                                </Link>
                            </div>
                            <div className={styles.miniListings}>
                                {userListings.slice(0, 4).map((item) => (
                                    <Link
                                        key={item.id}
                                        href={`/listing/${item.id}`}
                                        className={styles.miniListingCard}
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={getListingImage(item.images, item.category)}
                                            alt={item.title}
                                            className={styles.miniImg}
                                            onError={(e) => {
                                                const fallback =
                                                    DEFAULT_CATEGORY_IMAGES[item.category] ||
                                                    DEFAULT_CATEGORY_IMAGES.other;
                                                if (e.currentTarget.src !== fallback) {
                                                    e.currentTarget.src = fallback;
                                                }
                                            }}
                                        />
                                        <div className={styles.miniInfo}>
                                            <span className={styles.miniTitle}>{item.title}</span>
                                            <span className={styles.miniPrice}>
                                                {formatPrice(item.currentBid || item.price)}
                                                {item.currentBid ? ' (Top bid)' : ''}
                                            </span>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Bio */}
                    {!editing && profile?.bio && (
                        <div className={styles.bioCard}>
                            <h2 className={styles.cardHeading} style={{ marginBottom: '8px' }}>About</h2>
                            <p className={styles.bioText}>{profile.bio}</p>
                        </div>
                    )}

                    {/* Privacy & Data Rights (DPDP) */}
                    <div className={styles.infoCard} style={{ marginBottom: '20px' }}>
                        <div className={styles.infoCardHeader}>
                            <h2 className={styles.cardHeading}>Privacy, Consent &amp; Data Rights</h2>
                            <Link href="/privacy" className={styles.inlineEditBtn}>
                                Privacy v{LEGAL_VERSION}
                            </Link>
                        </div>
                        <p className={styles.dpdpHint}>
                            You accepted Terms v{LEGAL_VERSION} &amp; Privacy v{LEGAL_VERSION}. Export your
                            stored data, unsubscribe from campus-drop alerts, withdraw consent, or delete your account anytime.
                        </p>
                        <label className={styles.analyticsToggle}>
                            <input
                                type="checkbox"
                                checked={analyticsOn}
                                onChange={handleAnalyticsToggle}
                                disabled={analyticsBusy}
                            />
                            <span>
                                <strong>Usage analytics (PostHog):</strong>{' '}
                                {analyticsOn
                                    ? 'On — you share anonymous page views and marketplace events to help improve SwapSociety. No messages, descriptions or contact details are collected.'
                                    : 'Off — no usage analytics are collected. Turn this on to share anonymous page views and marketplace events to help improve SwapSociety.'}
                            </span>
                        </label>
                        <div className={styles.dpdpActions}>
                            <button
                                type="button"
                                className={styles.dpdpBtn}
                                onClick={() => {
                                    if (!user) return;
                                    exportUserDataBundle(user.uid);
                                    showToast('Downloaded your SwapSociety data bundle (JSON)', 'success');
                                }}
                            >
                                <Download size={15} /> Export My Data
                            </button>
                            <button
                                type="button"
                                className={styles.dpdpBtn}
                                onClick={async () => {
                                    const targetEmail = user?.email || profile?.email || '';
                                    if (!targetEmail) return;
                                    await unsubscribeFromDrops(targetEmail);
                                    showToast(`Unsubscribed ${targetEmail} from drop alerts`, 'info');
                                }}
                            >
                                <BellOff size={15} /> Unsubscribe Alerts
                            </button>
                            <button
                                type="button"
                                className={styles.dpdpWarnBtn}
                                onClick={async () => {
                                    if (!user) return;
                                    await withdrawConsentRecord(user.uid);
                                    window.dispatchEvent(new Event('ss-consent-updated'));
                                    showToast('Consent withdrawn and logged. Signing you out.', 'info');
                                    await logOut();
                                }}
                            >
                                <ShieldOff size={15} /> Withdraw Consent
                            </button>
                            <button
                                type="button"
                                className={styles.dpdpDangerBtn}
                                onClick={async () => {
                                    if (!user) return;
                                    const confirmed = window.confirm(
                                        'Delete your SwapSociety profile, active listings, and device data? This cannot be undone.'
                                    );
                                    if (!confirmed) return;
                                    await deleteAccountAndLocalData(user.uid);
                                    showToast('Account data deleted', 'info');
                                    await logOut();
                                }}
                            >
                                <Trash2 size={15} /> Delete Account
                            </button>
                        </div>
                    </div>

                    {/* Account Footer */}
                    <div className={styles.footerRow}>
                        <Link href="/explore" className={styles.exploreLink}>
                            Browse Marketplace →
                        </Link>
                        <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
                            <LogOut size={16} />
                            <span>Log Out</span>
                        </button>
                    </div>
                </motion.div>
            </div>
        </div>
    );
}

export default function ProfilePage() {
    return (
        <ProtectedRoute>
            <Suspense fallback={<div className="container" style={{ padding: '80px 0', textAlign: 'center' }}>Loading profile…</div>}>
                <ProfileContent />
            </Suspense>
        </ProtectedRoute>
    );
}
