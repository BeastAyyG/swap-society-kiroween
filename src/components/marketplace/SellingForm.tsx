'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ChevronDown, Sparkles, Camera, RefreshCw, Building2, AlertCircle } from 'lucide-react';
import { CATEGORIES, formatPrice, BIDDING_ENABLED, normalizeIndianPhone, isValidIndianPhone } from '@/lib/utils';
import { createListing, fileToCompressedDataUrl, getUserDailyListingCount, MAX_DAILY_LISTINGS_PER_USER } from '@/lib/listings';
import { compressImageFile, uploadImageToCloudinary, cloudinaryAccountForHostel, isLiveTestHostel, TEST_RUN_WAIT_MESSAGE, formatBytes } from '@/lib/cloudinary';
import { trackListingCreated } from '@/lib/analytics';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/components/providers/AuthProvider';
import Segmented from '@/components/ui/Segmented';
import HostelPhotoBadge from '@/components/listing/HostelPhotoBadge';
import { Category, ItemType, ListingType, ListingCondition, RentalDuration } from '@/types';
import styles from './SellingForm.module.css';

interface SellingFormProps {
    onSuccess?: (newListingId: string) => void;
    onCancel?: () => void;
    defaultItemType?: ItemType;
    defaultListingType?: ListingType;
}

const MAX_PHOTOS = 1;

// A photo the seller captured: the compressed file that will be uploaded,
// its preview URL, and both sizes for the size line under the thumbnail.
interface PhotoItem {
    /** Compressed file, ready to upload to Cloudinary. */
    file: File;
    originalSize: number;
    compressedSize: number;
    /** Object URL of the compressed file: the true preview. */
    previewUrl: string;
}

function createCameraFilename(): string {
    return `camera_${Date.now()}.jpg`;
}

const CONDITION_LABELS: Record<ListingCondition, string> = {
    'like-new': 'Like new',
    good: 'Good',
    fair: 'Fair',
    'well-used': 'Well used',
};

export default function SellingForm({
    onSuccess,
    onCancel,
    defaultItemType = 'non-perishable',
    defaultListingType = 'sale',
}: SellingFormProps) {
    const { showToast } = useToast();
    const { user, profile, updateLocalProfile } = useAuth();
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState<Category>('electronics');
    const [itemType, setItemType] = useState<ItemType>(defaultItemType);
    const [listingType, setListingType] = useState<ListingType>(defaultListingType);
    const [condition, setCondition] = useState<ListingCondition>('like-new');

    const [price, setPrice] = useState('');
    const [approxPrice, setApproxPrice] = useState('');
    const [quantity, setQuantity] = useState('1');

    const [rentalDuration, setRentalDuration] = useState<RentalDuration>('day');
    const [rentalStartDate, setRentalStartDate] = useState('');
    const [rentalEndDate, setRentalEndDate] = useState('');
    const [rentalNotes, setRentalNotes] = useState('');
    const [deposit, setDeposit] = useState('');

    const [isAuction, setIsAuction] = useState(false);
    const [auctionStartTime, setAuctionStartTime] = useState('');
    const [auctionEndTime, setAuctionEndTime] = useState('');
    const [startingBid, setStartingBid] = useState('');

    // Hostel is locked to the seller's registered profile hostel (testing phase: hostel-exclusive)
    const hostel = profile?.hostel?.trim() || '';

    // Seller identity comes from the signed-in profile. The mobile number is
    // editable here and saved back to that profile before publishing.
    const sellerName = profile?.name || user?.displayName || '';
    const sellerPhone = normalizeIndianPhone(profile?.phone || '');
    const [mobileNumber, setMobileNumber] = useState(sellerPhone);
    const [phoneError, setPhoneError] = useState('');
    const phoneInputRef = useRef<HTMLInputElement>(null);
    const phoneEditedRef = useRef(false);

    // Photos are compressed in the browser before upload (see
    // src/lib/cloudinary.ts). Each entry keeps the compressed file that
    // will be uploaded, its preview URL, and both sizes for the preview.
    const [photos, setPhotos] = useState<PhotoItem[]>([]);
    const [photoError, setPhotoError] = useState('');
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [dailyCountState, setDailyCountState] = useState<number | null>(null);

    useEffect(() => {
        if (!user?.uid) return;
        let active = true;
        getUserDailyListingCount(user.uid, itemType)
            .then((count) => {
                if (active) setDailyCountState(count);
            })
            .catch(() => {
                if (active) setDailyCountState(null);
            });
        return () => {
            active = false;
        };
    }, [user?.uid, itemType]);

    const dailyCount = user?.uid ? dailyCountState : null;
    const isDailyLimitReached = dailyCount !== null && dailyCount >= MAX_DAILY_LISTINGS_PER_USER;

    // Live camera capture modal state (camera-only product photography)
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
    const [cameraStarting, setCameraStarting] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);

    const stopCameraStream = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    };

    useEffect(() => {
        return () => stopCameraStream();
    }, []);

    useEffect(() => {
        if (!phoneEditedRef.current) {
            setMobileNumber(sellerPhone);
        }
    }, [sellerPhone]);

    useEffect(() => {
        if (cameraOpen && streamRef.current && videoRef.current && videoRef.current.srcObject !== streamRef.current) {
            videoRef.current.srcObject = streamRef.current;
            void videoRef.current.play().catch(() => {});
        }
    }, [cameraOpen, cameraStarting]);

    const startCameraStream = async (facing: 'environment' | 'user') => {
        stopCameraStream();
        setCameraError(null);
        setCameraOpen(true);

        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            setCameraError('Live camera access is unavailable in this browser. Open SwapSociety in a supported camera-enabled browser to capture product photos.');
            return;
        }

        setCameraStarting(true);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: facing } },
                audio: false,
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play().catch(() => {});
            }
        } catch (err) {
            stopCameraStream();
            const message =
                err instanceof Error && err.name === 'NotAllowedError'
                    ? 'Camera permission was denied. Allow camera access in your browser settings and retry.'
                    : 'Could not open your camera. Check camera permissions or hardware and try again.';
            setCameraError(message);
        } finally {
            setCameraStarting(false);
        }
    };

    const handleOpenCamera = () => {
        void startCameraStream(cameraFacing);
    };

    const handleSwitchCamera = () => {
        const next = cameraFacing === 'environment' ? 'user' : 'environment';
        setCameraFacing(next);
        void startCameraStream(next);
    };

    const handleCapturePhoto = async () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth || !video.videoHeight) return;

        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', 0.88)
        );
        if (blob) {
            const capturedFile = new File([blob], createCameraFilename(), {
                type: 'image/jpeg',
            });
            stopCameraStream();
            setCameraOpen(false);
            await addCapturedPhoto(capturedFile);
        }
    };

    const addCapturedPhoto = async (capturedFile: File) => {
        const room = MAX_PHOTOS - photos.length;
        if (room <= 0) {
            showToast('You can add only 1 photo of your product', 'warning');
            return;
        }

        setUploadingPhotos(true);
        try {
            // Compress in the browser first (max 1600px, quality 0.8) so the
            // upload stays small and Cloudinary credits last. The preview is
            // the compressed file itself, with the original vs compressed
            // sizes shown under the thumbnail.
            let item: PhotoItem;
            try {
                const compressed = await compressImageFile(capturedFile);
                item = {
                    file: compressed.file,
                    originalSize: compressed.originalSize,
                    compressedSize: compressed.compressedSize,
                    previewUrl: compressed.previewUrl,
                };
            } catch {
                let preview: string;
                try {
                    preview = await fileToCompressedDataUrl(capturedFile);
                } catch {
                    preview = URL.createObjectURL(capturedFile);
                }
                item = {
                    file: capturedFile,
                    originalSize: capturedFile.size,
                    compressedSize: capturedFile.size,
                    previewUrl: preview,
                };
            }
            setPhotos((prev) => [...prev, item]);
            setPhotoError('');
        } finally {
            setUploadingPhotos(false);
        }
    };

    const handleRemoveImage = (index: number) => {
        const photo = photos[index];
        if (photo && photo.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(photo.previewUrl);
        }
        setPhotos((prev) => prev.filter((_, i) => i !== index));
    };

    const isBlackMarket = itemType === 'perishable';

    const selectItemType = (next: ItemType) => {
        setItemType(next);
        if (next === 'perishable') {
            setListingType('sale');
        }
    };

    const MAX_PRICE = 99999;
    const MAX_QUANTITY = 99;

    const numPrice = Number(price) || 0;
    const numApprox = Number(approxPrice) || 0;
    const numQuantity = Number(quantity);

    const priceError = price !== '' && (numPrice <= 0 || numPrice > MAX_PRICE);
    const approxPriceError = approxPrice !== '' && (numApprox < 0 || numApprox > MAX_PRICE);
    const quantityError =
        quantity !== '' &&
        (Number.isNaN(numQuantity) || numQuantity < 1 || numQuantity > MAX_QUANTITY || !Number.isInteger(numQuantity));

    const savings = numApprox > numPrice ? numApprox - numPrice : 0;
    const savingsPercent = numApprox > numPrice ? Math.round((savings / numApprox) * 100) : 0;
    const isRent = !isBlackMarket && (listingType === 'rent' || listingType === 'both');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (uploadingPhotos) {
            showToast('Still processing your photos, please wait a moment', 'info');
            return;
        }
        if (photos.length === 0) {
            setPhotoError('A photo of the item is required to publish a listing.');
            showToast('Please attach a photo of the item before listing', 'error');
            return;
        }
        setPhotoError('');
        if (!title.trim()) {
            showToast('Please enter an item title', 'error');
            return;
        }
        if (!price || numPrice <= 0) {
            showToast('Please enter a valid price', 'error');
            return;
        }
        if (numPrice > MAX_PRICE) {
            showToast('Price must be below ₹1,00,000 (1 lakh)', 'error');
            return;
        }
        if (numApprox > MAX_PRICE) {
            showToast('Original price must be below ₹1,00,000 (1 lakh)', 'error');
            return;
        }
        if (numApprox < 0) {
            showToast('Original price cannot be negative', 'error');
            return;
        }
        if (!quantity || Number.isNaN(numQuantity) || numQuantity < 1 || numQuantity > MAX_QUANTITY || !Number.isInteger(numQuantity)) {
            showToast('Quantity must be between 1 and 99 (below 100)', 'error');
            return;
        }
        if (!user) {
            showToast('Please log in again to publish a listing', 'error');
            return;
        }
        try {
            const currentDailyCount = await getUserDailyListingCount(user.uid, itemType);
            if (currentDailyCount >= MAX_DAILY_LISTINGS_PER_USER) {
                setDailyCountState(currentDailyCount);
                showToast(
                    `Daily limit reached: Maximum ${MAX_DAILY_LISTINGS_PER_USER} listings per day allowed for ${isBlackMarket ? 'Black Market' : 'Essential'} items.`,
                    'error'
                );
                return;
            }
        } catch (err) {
            console.warn('Could not check daily listing count:', err);
        }
        const normalizedPhone = normalizeIndianPhone(mobileNumber);
        if (!isValidIndianPhone(normalizedPhone)) {
            setPhoneError('Enter a valid 10-digit Indian mobile number.');
            phoneInputRef.current?.focus();
            return;
        }
        setPhoneError('');
        const trimmedHostel = hostel.trim();
        if (!trimmedHostel) {
            showToast('Please set your hostel in your profile before listing', 'error');
            return;
        }
        // Test run: only Vedavati, Ganga and Saraswati (NH) are live. A user
        // from any other hostel is asked to wait, and no listing is created
        // for a non-live hostel.
        if (!isLiveTestHostel(trimmedHostel)) {
            showToast(TEST_RUN_WAIT_MESSAGE, 'info');
            return;
        }

        const toIsoIfValid = (val: string) => {
            if (!val) return undefined;
            const parsed = new Date(val);
            return Number.isNaN(parsed.getTime()) ? val : parsed.toISOString();
        };

        setSubmitting(true);
        try {
            if (normalizedPhone !== sellerPhone) {
                if (db) {
                    try {
                        await setDoc(doc(db, 'users', user.uid), { phone: normalizedPhone }, { merge: true });
                    } catch (err) {
                        console.error('Could not save seller phone:', err);
                        showToast('Could not save your mobile number. Please update it in your profile and try again.', 'error');
                        return;
                    }
                }
                updateLocalProfile?.({ phone: normalizedPhone });
                try {
                    localStorage.setItem('swapsociety_buyer_phone', normalizedPhone);
                } catch {
                    // Local persistence is optional; the profile is already updated.
                }
            }

            // Upload the compressed photos to Cloudinary first (free, no
            // card). Photos route BY HOSTEL: Vedavati -> pkezloez, Ganga ->
            // quebqzhz, Saraswati (NH) -> xnlmuwx5, Bhramaputra (Ganga B) ->
            // mvwqsaq7. If the hostel's account
            // is not configured, or an upload fails, createListing falls
            // back to compressed previews, so the listing still publishes
            // with photos. Photos are never sent to another hostel's
            // account.
            let uploadedImageUrls: string[] = [];
            const hostelAccount = cloudinaryAccountForHostel(trimmedHostel);
            if (photos.length > 0 && hostelAccount) {
                try {
                    const results = await Promise.all(
                        photos.map((photo) => uploadImageToCloudinary(photo.file, photo.file.name, hostelAccount))
                    );
                    uploadedImageUrls = results.map((r) => r.secureUrl);
                } catch (err) {
                    console.warn('Cloudinary upload failed, falling back to compressed previews:', err);
                    showToast('Photo upload failed, using compressed previews instead', 'warning');
                }
            }

            const newId = await createListing(
                {
                    title: title.trim(),
                    description: description.trim() || 'No description provided.',
                    category,
                    itemType,
                    condition,
                    listingType: isBlackMarket ? 'sale' : listingType,
                    price: numPrice,
                    quantity: Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(numQuantity) || 1)),
                    approxPrice: numApprox > 0 ? numApprox : undefined,
                    rentalDuration: isRent ? rentalDuration : undefined,
                    rentalStartDate: rentalStartDate || undefined,
                    rentalEndDate: rentalEndDate || undefined,
                    rentalNotes: rentalNotes.trim() || undefined,
                    deposit: deposit ? Number(deposit) : undefined,
                    isAuction: BIDDING_ENABLED ? isAuction : false,
                    auctionStartTime: BIDDING_ENABLED && isAuction ? toIsoIfValid(auctionStartTime) : undefined,
                    auctionEndTime: BIDDING_ENABLED && isAuction ? toIsoIfValid(auctionEndTime) : undefined,
                    startingBid: BIDDING_ENABLED && isAuction && startingBid !== '' ? Number(startingBid) : undefined,
                    sellerId: user.uid,
                    sellerName,
                    sellerAvatar: profile?.avatar || user.photoURL || '',
                    sellerPhone: normalizedPhone,
                    sellerUniversity: trimmedHostel,
                    hostel: trimmedHostel,
                    // Reputation is server-owned (F8). Seed the display value from
                    // the profile's rating and never invent a 5.0.
                    sellerRating: profile?.rating ?? 0,
                    status: 'active',
                },
                photos.map((photo) => photo.file),
                photos.map((photo) => photo.previewUrl),
                uploadedImageUrls
            );

            showToast('Listing published', 'success');
            // Sanitized analytics only (category and flags, no title,
            // description, price, or identity). No-ops unless opted in.
            trackListingCreated(category, listingType, BIDDING_ENABLED ? isAuction : false);
            if (onSuccess) onSuccess(newId);
        } catch (err) {
            console.error('Error creating listing:', err);
            showToast('Failed to create listing. Please try again.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const canAddMore = photos.length < MAX_PHOTOS;

    // Test-run gate: the user's hostel is set but not one of the three live
    // hostels (Vedavati, Ganga, Saraswati (NH)). They see the wait message
    // in the form and cannot publish.
    const isHostelGated = hostel.trim() !== '' && !isLiveTestHostel(hostel);

    return (
        <>
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <div className={styles.header}>
                <h2 className={styles.title}>List an item</h2>
                <p className={styles.subtitle}>Buyers reach you on WhatsApp.</p>
            </div>

            {isHostelGated && (
                <p className={styles.testRunNotice} role="status">
                    {TEST_RUN_WAIT_MESSAGE}
                </p>
            )}

            {/* Photos */}
            <div className={styles.photoSection}>
            <div style={{ marginBottom: 8 }}>
                <span className={styles.label}>
                    Product photo <span className={styles.required}>*</span>
                </span>
            </div>
            <section className={styles.photoRow}>
                {photos.map((photo, i) => (
                    <div key={i} className={styles.thumbWrap}>
                        <div className={styles.thumb}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.previewUrl} alt={`Photo ${i + 1}`} className={styles.thumbImg} />
                            <HostelPhotoBadge hostel={hostel} variant="thumb" />
                            <button
                                type="button"
                                onClick={() => handleRemoveImage(i)}
                                className={styles.thumbRemove}
                                aria-label={`Remove photo ${i + 1}`}
                            >
                                <X size={12} />
                            </button>
                        </div>
                        <span className={styles.thumbSize}>
                            {formatBytes(photo.originalSize)} → {formatBytes(photo.compressedSize)}
                        </span>
                    </div>
                ))}
                {canAddMore && (
                    <button
                        type="button"
                        onClick={handleOpenCamera}
                        className={`${styles.addTile} ${photoError ? styles.addTileError : ''}`}
                        aria-label="Take photo from camera"
                    >
                        <Camera size={22} />
                        <span>{uploadingPhotos ? 'Saving…' : 'Take photo'}</span>
                    </button>
                )}
            </section>
            {photoError ? (
                <span className={styles.fieldError} role="alert" style={{ display: 'block', marginTop: 6 }}>
                    {photoError}
                </span>
            ) : (
                <p className={styles.hint}>Camera only · 1 photo only (required) · Photo compressed before upload</p>
            )}
            </div>

            {/* Details */}
            <section className={styles.section}>
                <div className={styles.sectionHead}>
                    <div>
                        <span className={styles.sectionTitle}>Details</span>
                        <span className={styles.quotaBadge}>
                            {dailyCount !== null
                                ? `${dailyCount}/${MAX_DAILY_LISTINGS_PER_USER} today`
                                : `Max ${MAX_DAILY_LISTINGS_PER_USER}/day`}
                        </span>
                    </div>
                    <Segmented
                        ariaLabel="Item type"
                        value={itemType}
                        onChange={selectItemType}
                        className={styles.sectionToggle}
                        options={[
                            { value: 'non-perishable', label: 'Items' },
                            { value: 'perishable', label: 'Black Market' },
                        ]}
                    />
                </div>
                {isDailyLimitReached && (
                    <div className={styles.limitNotice} role="alert">
                        <AlertCircle size={16} />
                        <span>
                            Daily limit reached: You have already created {dailyCount}/{MAX_DAILY_LISTINGS_PER_USER}{' '}
                            {isBlackMarket ? 'Black Market' : 'Essential'} listings today. You can post more tomorrow.
                        </span>
                    </div>
                )}

                <input
                    type="text"
                    placeholder="What are you listing?"
                    className={`${styles.input} ${styles.inputTitle}`}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                />

                <div className={styles.twoCol}>
                    <div className={styles.selectWrap}>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value as Category)}
                            className={`${styles.input} ${styles.select}`}
                        >
                            {CATEGORIES.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                </option>
                            ))}
                        </select>
                        <ChevronDown size={16} className={styles.selectChevron} />
                    </div>
                    <div className={styles.selectWrap}>
                        <select
                            value={condition}
                            onChange={(e) => setCondition(e.target.value as ListingCondition)}
                            className={`${styles.input} ${styles.select}`}
                        >
                            {Object.entries(CONDITION_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        <ChevronDown size={16} className={styles.selectChevron} />
                    </div>
                </div>

                <textarea
                    rows={3}
                    placeholder="Condition, specs, why you're selling…"
                    className={`${styles.input} ${styles.textarea}`}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                />
            </section>

            {/* Price */}
            <section className={styles.section}>
                <div className={styles.sectionHead}>
                    <span className={styles.sectionTitle}>Price</span>
                    <Segmented
                        ariaLabel="Listing type"
                        value={isBlackMarket ? 'sale' : listingType}
                        onChange={(val) => {
                            if (!isBlackMarket) {
                                setListingType(val);
                            }
                        }}
                        className={isBlackMarket ? styles.sectionToggle : styles.sectionToggle3}
                        options={
                            isBlackMarket
                                ? [{ value: 'sale', label: 'Sell' }]
                                : [
                                      { value: 'sale', label: 'Sell' },
                                      { value: 'rent', label: 'Rent' },
                                      { value: 'both', label: 'Both' },
                                  ]
                        }
                    />
                </div>

                <div className={styles.twoCol}>
                    <div className={styles.field}>
                        <label className={styles.label}>
                            {isRent ? 'Rent per rental period' : 'Price'}
                            <span className={styles.required}>*</span>
                        </label>
                        <div className={`${styles.prefixWrap} ${priceError ? styles.inputError : ''}`}>
                            <span className={styles.prefix}>₹</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                placeholder="0"
                                className={`${styles.input} ${styles.inputPrefixed}`}
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                min="1"
                                max={MAX_PRICE}
                                aria-invalid={priceError}
                            />
                        </div>
                        {price !== '' && numPrice > MAX_PRICE ? (
                            <span className={styles.fieldError} role="alert">
                                Price must be below ₹1,00,000 (1 lakh)
                            </span>
                        ) : price !== '' && numPrice <= 0 ? (
                            <span className={styles.fieldError} role="alert">
                                Please enter a valid price greater than ₹0
                            </span>
                        ) : (
                            <span className={styles.fieldHint}>Must be below ₹1,00,000 (1 lakh)</span>
                        )}
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Original price</label>
                        <div className={`${styles.prefixWrap} ${approxPriceError ? styles.inputError : ''}`}>
                            <span className={styles.prefix}>₹</span>
                            <input
                                type="number"
                                inputMode="numeric"
                                placeholder="Optional"
                                className={`${styles.input} ${styles.inputPrefixed}`}
                                value={approxPrice}
                                onChange={(e) => setApproxPrice(e.target.value)}
                                min="0"
                                max={MAX_PRICE}
                                aria-invalid={approxPriceError}
                            />
                        </div>
                        {approxPrice !== '' && numApprox > MAX_PRICE ? (
                            <span className={styles.fieldError} role="alert">
                                Original price must be below ₹1,00,000 (1 lakh)
                            </span>
                        ) : approxPrice !== '' && numApprox < 0 ? (
                            <span className={styles.fieldError} role="alert">
                                Original price cannot be negative
                            </span>
                        ) : (
                            <span className={styles.fieldHint}>Optional · Must be below ₹1,00,000</span>
                        )}
                    </div>
                </div>

                <div className={styles.field}>
                    <label className={styles.label}>Quantity available</label>
                    <input
                        type="number"
                        inputMode="numeric"
                        placeholder="1"
                        className={`${styles.input} ${quantityError ? styles.inputError : ''}`}
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        min="1"
                        max={MAX_QUANTITY}
                        step="1"
                        aria-invalid={quantityError}
                    />
                    {quantityError ? (
                        <span className={styles.fieldError} role="alert">
                            Quantity must be between 1 and 99 (below 100)
                        </span>
                    ) : (
                        <span className={styles.fieldHint}>Must be below 100 (1 – 99 items)</span>
                    )}
                </div>

                {savings > 0 && (
                    <div className={styles.savings}>
                        <Sparkles size={14} />
                        <span>
                            Saves {formatPrice(savings)} ({savingsPercent}%)
                        </span>
                    </div>
                )}

                <AnimatePresence initial={false}>
                    {isRent && (
                        <motion.div
                            key="rent"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className={styles.collapse}
                        >
                            <div className={styles.subBlock}>
                                <div className={styles.twoCol}>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Rental period</label>
                                        <div className={styles.selectWrap}>
                                            <select
                                                value={rentalDuration}
                                                onChange={(e) => setRentalDuration(e.target.value as RentalDuration)}
                                                className={`${styles.input} ${styles.select}`}
                                            >
                                                <option value="day">Per day</option>
                                                <option value="week">Per week</option>
                                                <option value="month">Per month</option>
                                            </select>
                                            <ChevronDown size={16} className={styles.selectChevron} />
                                        </div>
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Deposit</label>
                                        <div className={styles.prefixWrap}>
                                            <span className={styles.prefix}>₹</span>
                                            <input
                                                type="number"
                                                inputMode="numeric"
                                                placeholder="0"
                                                className={`${styles.input} ${styles.inputPrefixed}`}
                                                value={deposit}
                                                onChange={(e) => setDeposit(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className={styles.twoCol}>
                                    <div className={styles.field}>
                                        <label className={styles.label}>From</label>
                                        <input
                                            type="date"
                                            className={styles.input}
                                            value={rentalStartDate}
                                            onChange={(e) => setRentalStartDate(e.target.value)}
                                        />
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Until</label>
                                        <input
                                            type="date"
                                            className={styles.input}
                                            value={rentalEndDate}
                                            onChange={(e) => setRentalEndDate(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className={styles.field}>
                                    <label className={styles.label}>Return notes</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Return by Monday 6 PM"
                                        className={styles.input}
                                        value={rentalNotes}
                                        onChange={(e) => setRentalNotes(e.target.value)}
                                    />
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {BIDDING_ENABLED && (
                    <>
                        <label className={styles.switchRow} htmlFor="enable-bidding">
                            <input
                                id="enable-bidding"
                                type="checkbox"
                                className={styles.switchInput}
                                checked={isAuction}
                                onChange={(e) => setIsAuction(e.target.checked)}
                            />
                            <span className={styles.switchLabel}>Allow bidding</span>
                            <span className={styles.switch} aria-hidden="true" />
                        </label>

                        <AnimatePresence initial={false}>
                            {isAuction && (
                                <motion.div
                                    key="auction"
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.22, ease: 'easeOut' }}
                                    className={styles.collapse}
                                >
                                    <div className={styles.subBlock}>
                                        <div className={styles.twoCol}>
                                            <div className={styles.field}>
                                                <label className={styles.label}>Starts</label>
                                                <input
                                                    type="datetime-local"
                                                    className={styles.input}
                                                    value={auctionStartTime}
                                                    onChange={(e) => setAuctionStartTime(e.target.value)}
                                                />
                                            </div>
                                            <div className={styles.field}>
                                                <label className={styles.label}>Ends</label>
                                                <input
                                                    type="datetime-local"
                                                    className={styles.input}
                                                    value={auctionEndTime}
                                                    onChange={(e) => setAuctionEndTime(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className={styles.field}>
                                            <label className={styles.label}>Starting bid</label>
                                            <div className={styles.prefixWrap}>
                                                <span className={styles.prefix}>₹</span>
                                                <input
                                                    type="number"
                                                    inputMode="numeric"
                                                    placeholder="0"
                                                    className={`${styles.input} ${styles.inputPrefixed}`}
                                                    value={startingBid}
                                                    onChange={(e) => setStartingBid(e.target.value)}
                                                    min="0"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </>
                )}
            </section>

            {/* Contact — the mobile number is saved back to the seller profile */}
            <section className={styles.section}>
                <div className={styles.sectionHead}>
                    <span className={styles.sectionTitle}>Contact</span>
                </div>
                <div className={styles.threeCol}>
                    <div className={styles.field}>
                        <label className={styles.label}>Name</label>
                        <input
                            type="text"
                            className={styles.input}
                            value={sellerName || '—'}
                            readOnly
                            aria-readonly="true"
                            tabIndex={-1}
                        />
                    </div>
                    <div className={styles.field}>
                        <label htmlFor="listing-phone" className={styles.label}>
                            Mobile / WhatsApp<span className={styles.required}>*</span>
                        </label>
                        <div className={`${styles.prefixWrap} ${phoneError ? styles.inputError : ''}`}>
                            <span className={styles.prefix}>+91</span>
                            <input
                                ref={phoneInputRef}
                                id="listing-phone"
                                type="tel"
                                inputMode="numeric"
                                autoComplete="tel-national"
                                maxLength={15}
                                placeholder="10-digit mobile number"
                                className={`${styles.input} ${styles.inputPrefixed}`}
                                value={mobileNumber}
                                onChange={(e) => {
                                    phoneEditedRef.current = true;
                                    setMobileNumber(normalizeIndianPhone(e.target.value).slice(0, 10));
                                    setPhoneError('');
                                }}
                                aria-invalid={Boolean(phoneError)}
                                aria-describedby={phoneError ? 'listing-phone-error' : 'listing-phone-hint'}
                            />
                        </div>
                        {phoneError ? (
                            <span id="listing-phone-error" className={styles.fieldError} role="alert">
                                {phoneError}
                            </span>
                        ) : (
                            <span id="listing-phone-hint" className={styles.fieldHint}>
                                Saved to your profile so buyers can WhatsApp you.
                            </span>
                        )}
                    </div>
                    <div className={styles.field}>
                        <label htmlFor="listing-hostel" className={styles.label}>
                            Hostel (Auto-assigned)
                        </label>
                        <div className={styles.prefixWrap}>
                            <Building2 size={16} className={styles.prefix} />
                            <input
                                id="listing-hostel"
                                type="text"
                                className={`${styles.input} ${styles.inputPrefixed} ${styles.inputLocked}`}
                                value={hostel ? `${hostel} (Locked)` : 'Not set in profile'}
                                readOnly
                                aria-readonly="true"
                                tabIndex={-1}
                            />
                        </div>
                    </div>
                </div>
                <p className={styles.hint}>
                    Your product will be listed exclusively in your hostel ({hostel || 'Not set'}). Only students in your hostel can view and buy it.{' '}
                    {!hostel ? (
                        <Link href="/profile?mandatory=1" className={styles.hintLink}>
                            Set your hostel in your profile
                        </Link>
                    ) : (
                        <Link href="/profile" className={styles.hintLink}>
                            Edit profile
                        </Link>
                    )}
                </p>
            </section>

            <div className={styles.footer}>
                {onCancel && (
                    <button type="button" onClick={onCancel} className={styles.cancelBtn}>
                        Cancel
                    </button>
                )}
                <button type="submit" disabled={submitting || isHostelGated || isDailyLimitReached} className={styles.submitBtn}>
                    {submitting
                        ? 'Publishing…'
                        : isDailyLimitReached
                        ? `Daily limit reached (${dailyCount}/${MAX_DAILY_LISTINGS_PER_USER} today)`
                        : 'Publish'}
                </button>
            </div>
        </form>

        {cameraOpen && (
            <div className={styles.cameraOverlay} role="dialog" aria-modal="true" aria-label="Take product photo">
                <div className={styles.cameraModal}>
                    <div className={styles.cameraHeader}>
                        <span>Take a photo</span>
                        <button
                            type="button"
                            onClick={() => {
                                stopCameraStream();
                                setCameraOpen(false);
                            }}
                            className={styles.cameraCloseBtn}
                            aria-label="Close camera"
                        >
                            <X size={18} />
                        </button>
                    </div>
                    <div className={styles.cameraViewport}>
                        <video ref={videoRef} autoPlay playsInline muted className={styles.cameraVideo} />
                        {cameraStarting && (
                            <div className={styles.cameraLoading}>Starting camera…</div>
                        )}
                        {cameraError && !cameraStarting && (
                            <div className={styles.cameraErrorState}>
                                <p>{cameraError}</p>
                                <button
                                    type="button"
                                    onClick={() => void startCameraStream(cameraFacing)}
                                    className={styles.cameraRetryBtn}
                                >
                                    Retry camera
                                </button>
                            </div>
                        )}
                    </div>
                    <div className={styles.cameraControls}>
                        <button
                            type="button"
                            onClick={handleSwitchCamera}
                            disabled={cameraStarting || Boolean(cameraError)}
                            className={styles.cameraSwitchBtn}
                        >
                            <RefreshCw size={16} />
                            Switch camera
                        </button>
                        <button
                            type="button"
                            onClick={handleCapturePhoto}
                            disabled={cameraStarting || Boolean(cameraError)}
                            className={styles.cameraShutterBtn}
                        >
                            <Camera size={18} />
                            Capture photo
                        </button>
                    </div>
                </div>
            </div>
        )}
        </>
    );
}
