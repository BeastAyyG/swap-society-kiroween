import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
};

// Spark-only: there are no Cloud Functions on the Spark plan (Blaze-only,
// not deployed), so this file exports no `functions` and initializes no
// App Check. Bidding, sales, ratings and public profiles all run through
// Firestore rules + client transactions. The functions/ directory is kept
// in the repo, marked Blaze-only, for a future Blaze deployment.

const USE_EMULATORS =
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' ||
    process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === 'true';

const globalForFirebase = globalThis as typeof globalThis & {
    __firebaseEmulatorsConnected?: boolean;
};

// Only initialize Firebase when API key is present (skips build/SSR prerendering)
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

if (firebaseConfig.apiKey) {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    if (USE_EMULATORS && !globalForFirebase.__firebaseEmulatorsConnected) {
        globalForFirebase.__firebaseEmulatorsConnected = true;
        if (auth) {
            connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        }
        if (db) {
            connectFirestoreEmulator(db, '127.0.0.1', 8080);
        }
    }
}

export { auth, db, storage };
export default app;
