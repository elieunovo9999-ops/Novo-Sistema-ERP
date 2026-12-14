import {
  GoogleAuthProvider,
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from '../services/firebase';

export { auth };

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

let persistenceReadyPromise: Promise<void> | null = null;
function ensureLocalPersistence(): Promise<void> {
  if (!persistenceReadyPromise) {
    persistenceReadyPromise = setPersistence(auth, browserLocalPersistence).catch(() => {});
  }
  return persistenceReadyPromise;
}

function dispatchAuthEvents(user: User | null) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('nexxus:firebase-auth-changed', {
      detail: { uid: user?.uid ?? null, email: user?.email ?? null },
    })
  );
  if (user) {
    window.dispatchEvent(new CustomEvent('nexxus:procurement-updated'));
  }
}

if (typeof window !== 'undefined') {
  ensureLocalPersistence();
  onAuthStateChanged(auth, (user) => {
    dispatchAuthEvents(user);
  });
}

function mapFirebaseAuthError(err: any): Error {
  const code = String(err?.code || '');
  if (code === 'auth/popup-blocked') {
    return new Error(
      'O navegador bloqueou a janela de login Google. Permita pop-ups para este site e tente novamente.'
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Autenticação Google cancelada antes da conclusão.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error(
      'Domínio não autorizado no Firebase Authentication. Verifique a lista de domínios autorizados.'
    );
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Falha de rede ao contactar os serviços Google. Verifique a ligação à internet.');
  }
  return err instanceof Error ? err : new Error('Não foi possível iniciar sessão com a Conta Google.');
}

export async function signInWithGoogle(): Promise<User> {
  await ensureLocalPersistence();
  try {
    const credential = await signInWithPopup(auth, googleAuthProvider);
    dispatchAuthEvents(credential.user);
    return credential.user;
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function logOutFirebase(): Promise<void> {
  await signOut(auth);
  dispatchAuthEvents(null);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Autenticação Google obrigatória para aceder ao motor WMS.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
