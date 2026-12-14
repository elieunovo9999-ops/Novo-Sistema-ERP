import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  Firestore,
  setLogLevel,
  memoryLocalCache,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Silence non-fatal transient stream retry notices in browser consoles
setLogLevel('error');

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);

export const dbFirestore: Firestore = (() => {
  const databaseId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
        localCache: memoryLocalCache(),
      },
      databaseId
    );
  } catch {
    // Fallback if firestore was already configured
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }
})();

export const db = dbFirestore;
export { app };

export function onAuthenticatedCloudSync(callback: () => Promise<void> | void): () => void {
  let active = true;
  if (auth.currentUser) {
    Promise.resolve(callback()).catch(() => {});
  }
  const unsub = onAuthStateChanged(auth, (user) => {
    if (active && user) {
      Promise.resolve(callback()).catch(() => {});
    }
  });
  return () => {
    active = false;
    unsub();
  };
}

let connectionTested = false;

async function testConnection() {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(dbFirestore, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase connection check: client is operating in offline mode.');
    }
  }
}

onAuthenticatedCloudSync(() => testConnection());
