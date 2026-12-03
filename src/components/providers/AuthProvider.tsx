'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
    User as FirebaseUser,
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    sendEmailVerification,
    signInWithEmailAndPassword,
    signInWithPopup,
    GoogleAuthProvider,
    signOut,
    updateProfile,
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { isEduInEmail, EDU_IN_ONLY_ERROR } from '@/lib/auth';
import { resetAnalytics } from '@/lib/analytics';

// ── Types ──────────────────────────────────────────────
interface UserProfile {
    uid: string;
    name: string;
    email: string;
    avatar: string;
    university: string;
    hostel?: string;
    roomNumber?: string;
    phone?: string;
    bio: string;
    isVerified: boolean;
    // Reputation is DERIVED at read time from the reviews collection
    // (getDerivedRating) — no stored aggregate, no server recompute on
    // Spark. The client may read its own cached copy but can never write
    // these fields (the rules freeze them).
    rating?: number;
    totalReviews?: number;
    createdAt: string;
    department?: string;
    year?: string;
}

interface AuthContextType {
    user: FirebaseUser | null;
    profile: UserProfile | null;
    loading: boolean;
    signUp: (email: string, password: string, name: string, university: string) => Promise<string>;
    logIn: (email: string, password: string) => Promise<void>;
    googleSignIn: () => Promise<string>;
    guestSignIn: () => Promise<void>;
    logOut: () => Promise<void>;
    updateLocalProfile?: (updated: Partial<UserProfile>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

function withTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore auth profile request timed out')), ms)
        ),
    ]);
}

// ── Helper: save user profile to Firestore ─────────────
async function saveUserProfile(
    uid: string,
    data: { name: string; email: string; avatar: string; university: string }
) {
    if (!db) return;
    try {
        const ref = doc(db, 'users', uid);
        const snap = await withTimeout(getDoc(ref));

        if (!snap.exists()) {
            await withTimeout(
                setDoc(ref, {
                    ...data,
                    bio: '',
                    isVerified: false,
                    rating: 0,
                    totalReviews: 0,
                    listings: [],
                    wishlist: [],
                    createdAt: serverTimestamp(),
                })
            );
        }
    } catch (err) {
        console.warn('saveUserProfile skipped/timed out:', err);
    }
}

// ── Helper: fetch user profile from Firestore ──────────
async function fetchProfile(uid: string): Promise<UserProfile | null> {
    if (!db) return null;
    try {
        const snap = await withTimeout(getDoc(doc(db, 'users', uid)));
        if (!snap.exists()) return null;
        const d = snap.data();
        return {
            uid,
            name: d.name ?? '',
            email: d.email ?? '',
            avatar: d.avatar ?? '',
            university: d.university ?? '',
            hostel: d.hostel ?? '',
            roomNumber: d.roomNumber ?? '',
            phone: d.phone ?? '',
            bio: d.bio ?? '',
            isVerified: d.isVerified ?? false,
            rating: typeof d.rating === 'number' ? d.rating : 0,
            totalReviews: typeof d.totalReviews === 'number' ? d.totalReviews : 0,
            createdAt: d.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
            department: d.department ?? '',
            year: d.year ?? '',
        };
    } catch (err) {
        console.warn('fetchProfile skipped/timed out:', err);
        return null;
    }
}

// ── Safe projection for localStorage (never store refresh token) ────
// Security fix: only store safe, non-sensitive fields — never the full
// FirebaseUser object which contains stsTokenManager/refreshToken.
interface StoredUser {
    uid: string;
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
}

function toStoredUser(user: FirebaseUser): StoredUser {
    return {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
    };
}

const LOCAL_AUTH_KEY = 'swapsociety_auth_user';

function getStoredLocalUser(): { user: StoredUser | null; profile: UserProfile | null } {
    if (typeof window === 'undefined') return { user: null, profile: null };
    try {
        const stored = localStorage.getItem(LOCAL_AUTH_KEY);
        return stored ? JSON.parse(stored) : { user: null, profile: null };
    } catch {
        return { user: null, profile: null };
    }
}

function saveStoredLocalUser(user: FirebaseUser | StoredUser | null, profile: UserProfile | null) {
    if (typeof window === 'undefined') return;
    try {
        if (!user && !profile) {
            localStorage.removeItem(LOCAL_AUTH_KEY);
        } else {
            // Always project to safe subset — never serialize tokens
            const safeUser = user && 'stsTokenManager' in user
                ? toStoredUser(user as FirebaseUser)
                : user;
            localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify({ user: safeUser, profile }));
        }
    } catch (e) {
        console.error('Error saving local auth state:', e);
    }
}

// ── Provider ───────────────────────────────────────────
export default function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<FirebaseUser | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);

    // Listen to auth state
    useEffect(() => {
        if (!auth) {
            Promise.resolve().then(() => {
                const { user: savedUser, profile: savedProfile } = getStoredLocalUser();
                if (savedUser) setUser(savedUser as unknown as FirebaseUser);
                if (savedProfile) setProfile(savedProfile);
                setLoading(false);
            });
            return;
        }

        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (firebaseUser) {
                // ── edu.in gate on session restore (Spark-only) ─────────────
                // There is no `eduIn` custom claim on Spark (no blocking
                // function mints it). The gate is the token itself: the
                // email must end .edu.in. Verification is enforced
                // by the Firestore rules (email_verified must be true) —
                // an unverified user stays signed in after signup so the
                // "check your inbox" flow works, but cannot read or write
                // any data until they verify. logIn (below) refuses an
                // unverified password login outright.
                if (!isEduInEmail(firebaseUser.email ?? '')) {
                    await signOut(auth!);
                    setUser(null);
                    setProfile(null);
                    setLoading(false);
                    return;
                }

                const cached = getStoredLocalUser().profile;
                const matchingCached = cached && cached.uid === firebaseUser.uid ? cached : null;
                const fallbackProfile: UserProfile = {
                    uid: firebaseUser.uid,
                    name: matchingCached?.name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Student',
                    email: firebaseUser.email || matchingCached?.email || '',
                    avatar: matchingCached?.avatar || firebaseUser.photoURL || '',
                    university: matchingCached?.university || 'Campus Member',
                    hostel: matchingCached?.hostel || '',
                    roomNumber: matchingCached?.roomNumber || '',
                    phone: matchingCached?.phone || '',
                    bio: matchingCached?.bio || '',
                    isVerified: false,
                    rating: matchingCached?.rating ?? 0,
                    totalReviews: matchingCached?.totalReviews ?? 0,
                    createdAt: matchingCached?.createdAt || firebaseUser.metadata?.creationTime || new Date().toISOString(),
                    department: matchingCached?.department || '',
                    year: matchingCached?.year || '',
                };

                setUser(firebaseUser);
                setProfile((prev) => (prev?.uid === firebaseUser.uid ? prev : fallbackProfile));

                try {
                    let p = await fetchProfile(firebaseUser.uid);
                    // Fix 17: /users create now requires the verified campus
                    // gate, so an email/password signup has no profile doc
                    // until the mailbox is verified. Create it on the
                    // first verified sign-in when it is missing.
                    if (!p && firebaseUser.emailVerified) {
                        await saveUserProfile(firebaseUser.uid, {
                            name: fallbackProfile.name,
                            email: fallbackProfile.email,
                            avatar: fallbackProfile.avatar,
                            university: fallbackProfile.university,
                        });
                        p = await fetchProfile(firebaseUser.uid);
                    }
                    if (p) {
                        const merged = {
                            ...fallbackProfile,
                            ...p,
                            name: p.name || fallbackProfile.name,
                            email: p.email || fallbackProfile.email,
                            avatar: p.avatar || fallbackProfile.avatar,
                            university: p.university || fallbackProfile.university,
                            hostel: p.hostel || fallbackProfile.hostel,
                            roomNumber: p.roomNumber || fallbackProfile.roomNumber,
                            phone: p.phone || fallbackProfile.phone,
                        };
                        setProfile(merged);
                        saveStoredLocalUser(firebaseUser, merged);
                    }
                } finally {
                    setLoading(false);
                }
            } else {
                setUser(null);
                setProfile(null);
                setLoading(false);
            }
        });
        return () => unsubscribe();
    }, []);

    // Email/password sign-up
    const signUp = useCallback(
        async (email: string, password: string, name: string, university: string) => {
            if (!isEduInEmail(email)) throw new Error(EDU_IN_ONLY_ERROR);
            if (!auth) {
                // Local dev / offline fallback
                const emailPrefix = (email.split('@')[0] || 'user').toLowerCase();
                const uid = `user_${emailPrefix}`;
                const devUser = {
                    uid,
                    displayName: name,
                    email,
                    photoURL: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
                    isAnonymous: false,
                } as unknown as FirebaseUser;
                const devProfile: UserProfile = {
                    uid,
                    name,
                    email,
                    avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
                    university,
                    bio: 'Campus student',
                    isVerified: false,
                    createdAt: new Date().toISOString(),
                };
                setUser(devUser);
                setProfile(devProfile);
                saveStoredLocalUser(devUser, devProfile);
                return uid;
            }

            const cred = await createUserWithEmailAndPassword(auth, email, password);
            // Spark-only: no `eduIn` claim is minted (no blocking function).
            // The edu.in gate is the token email + email_verified, enforced by
            // the Firestore rules. The user stays signed in after signup so
            // the "check your inbox to verify" flow works; the rules block
            // their data access until they verify.
            await updateProfile(cred.user, { displayName: name });
            await saveUserProfile(cred.user.uid, {
                name,
                email,
                avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
                university,
            });
            // F3 (email squatting): prove mailbox ownership right after signup.
            // Password logins are refused while emailVerified === false (see
            // logIn below), so the user must click this link.
            try {
                await sendEmailVerification(cred.user);
            } catch (verificationErr) {
                console.warn('Could not send verification email:', verificationErr);
            }
            const p = await fetchProfile(cred.user.uid);
            setProfile(p);
            return cred.user.uid;
        },
        []
    );

    // Email/password log-in
    const logIn = useCallback(async (email: string, password: string) => {
        if (!isEduInEmail(email)) throw new Error(EDU_IN_ONLY_ERROR);
        if (!auth) {
            // Local dev / offline fallback
            const name = email.split('@')[0] || 'User';
            const uid = `user_${name.toLowerCase()}`;
            const devUser = {
                uid,
                displayName: name,
                email,
                photoURL: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
                isAnonymous: false,
            } as unknown as FirebaseUser;
            const devProfile: UserProfile = {
                uid,
                name,
                email,
                avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`,
                university: 'Campus University',
                bio: 'Campus student',
                isVerified: false,
                createdAt: new Date().toISOString(),
            };
            setUser(devUser);
            setProfile(devProfile);
            saveStoredLocalUser(devUser, devProfile);
            return;
        }

        const cred = await signInWithEmailAndPassword(auth, email, password);
        // Spark-only: no `eduIn` claim. The gate is the token email +
        // email_verified. An unverified mailbox cannot log in — the user
        // must click the verification link first. The login page maps
        // EMAIL_NOT_VERIFIED to the "verify your email" message.
        if (!cred.user.emailVerified) {
            await signOut(auth);
            throw new Error('EMAIL_NOT_VERIFIED');
        }
        // Fix 17: create the profile on a verified login when it is
        // missing (it could not be created at signup, before verification).
        let p = await fetchProfile(cred.user.uid);
        if (!p) {
            await saveUserProfile(cred.user.uid, {
                name: cred.user.displayName || cred.user.email?.split('@')[0] || 'Student',
                email: cred.user.email || '',
                avatar: cred.user.photoURL || '',
                university: 'Campus Member',
            });
            p = await fetchProfile(cred.user.uid);
        }
        setProfile(p);
    }, []);

    // Google sign-in (popup-based)
    const googleSignIn = useCallback(async () => {
        if (!auth) {
            throw new Error(EDU_IN_ONLY_ERROR);
        }

        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        // Check domain BEFORE creating the popup to prevent account creation (H-06)
        const result = await signInWithPopup(auth, provider);
        if (!isEduInEmail(result.user.email ?? '')) {
            await signOut(auth);
            throw new Error(EDU_IN_ONLY_ERROR);
        }
        const existing = await fetchProfile(result.user.uid);
        const immediateProfile: UserProfile = {
            uid: result.user.uid,
            name: existing?.name || result.user.displayName || 'Student',
            email: existing?.email || result.user.email || '',
            avatar: existing?.avatar || result.user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=U`,
            university: existing?.university || 'Campus Member',
            hostel: existing?.hostel || '',
            roomNumber: existing?.roomNumber || '',
            phone: existing?.phone || '',
            bio: existing?.bio || '',
            isVerified: false,
            createdAt: existing?.createdAt || result.user.metadata?.creationTime || new Date().toISOString(),
        };
        setUser(result.user);
        setProfile(immediateProfile);
        saveStoredLocalUser(result.user, immediateProfile);

        void saveUserProfile(result.user.uid, {
            name: immediateProfile.name,
            email: immediateProfile.email,
            avatar: immediateProfile.avatar,
            university: immediateProfile.university,
            ...(immediateProfile.hostel ? { hostel: immediateProfile.hostel } : {}),
            ...(immediateProfile.roomNumber ? { roomNumber: immediateProfile.roomNumber } : {}),
        });
        return result.user.uid;
    }, []);

    // Anonymous guest sign-in
    const guestSignIn = useCallback(async () => {
        throw new Error('Guest sign-in is disabled. Please sign in with your Campus email.');
    }, []);

    // Update local profile
    const updateLocalProfile = useCallback((updated: Partial<UserProfile>) => {
        setProfile((prev) => {
            const base: UserProfile = prev ?? {
                uid: user?.uid || '',
                name: user?.displayName || 'Student',
                email: user?.email || '',
                avatar: user?.photoURL || '',
                university: 'Campus Member',
                bio: '',
                isVerified: false,
                createdAt: new Date().toISOString(),
            };
            const merged = { ...base, ...updated };
            if (user) {
                saveStoredLocalUser(user, merged);
            }
            return merged;
        });
    }, [user]);

    // Log out
    const logOut = useCallback(async () => {
        if (auth) {
            await signOut(auth);
        }
        // Forget the analytics identity so the next user on this device
        // does not inherit the previous user's events.
        resetAnalytics();
        saveStoredLocalUser(null, null);
        setUser(null);
        setProfile(null);
    }, []);

    return (
        <AuthContext.Provider value={{ user, profile, loading, signUp, logIn, googleSignIn, guestSignIn, logOut, updateLocalProfile }}>
            {children}
        </AuthContext.Provider>
    );
}
