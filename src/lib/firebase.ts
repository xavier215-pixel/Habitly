import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
] as const;

let cachedAccessToken: string | null = null;

function getGoogleAuth() {
  const app = initializeApp(firebaseConfig);
  return getAuth(app);
}

/**
 * Optional Google Calendar connection used solely to obtain a short-lived
 * in-memory Calendar API access token. Habitly itself runs 100% locally
 * with no cloud database or required sign-in.
 */
export async function connectGoogleCalendar(): Promise<string> {
  const auth = getGoogleAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of CALENDAR_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not retrieve Google Calendar access token. Please try again.');
  }
  cachedAccessToken = credential.accessToken;
  return cachedAccessToken;
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function disconnectGoogleCalendar(): Promise<void> {
  cachedAccessToken = null;
  try {
    const auth = getGoogleAuth();
    await auth.signOut();
  } catch {
    // ignore if never initialized
  }
}
