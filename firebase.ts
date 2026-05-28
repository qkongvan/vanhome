import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';

// Force Firebase to be disabled as requested by the user ("ẩn firebase")
export const isFirebaseEnabled = false;

let app: any = null;
let db: any = null;
let auth: any = {
  onAuthStateChanged: (callback: any) => {
    // Simulate auth ready for local operation
    setTimeout(() => callback({ uid: 'local-user' }), 0);
    return () => {};
  },
  currentUser: { uid: 'local-user' }
};

export { db, auth };

// Helper to ensure anonymous auth (no-op when disabled)
export const ensureAnonymousAuth = async () => {
  return;
};
