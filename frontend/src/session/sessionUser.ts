import type { User } from '@supabase/supabase-js';

// The profile the UI reads. Built from the Supabase user object returned by
// authService.signUpUser (and by getSession later): identity fields come from
// the user itself, everything else from `user_metadata`, which is exactly the
// `options.data` object signUpUser sends.
export interface SessionUser {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  fullName: string;
  initials: string;
  age: number | null;
  university: string | null;
  occupation: string;
  /** occupation, or the free-text answer when occupation is "Other". */
  occupationLabel: string;
  emailConfirmed: boolean;
  createdAt: string | null;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function toSessionUser(user: User): SessionUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const firstName = text(meta.first_name);
  const lastName = text(meta.last_name);
  const email = user.email ?? '';
  const username = text(meta.username) || email.split('@')[0] || 'you';
  const occupation = text(meta.occupation);
  const other = text(meta.occupation_other);
  const ageNumber = Number(meta.age);
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || username;
  const initials =
    ((firstName[0] ?? '') + (lastName[0] ?? '')).toUpperCase() || username.slice(0, 2).toUpperCase();



  console.log("THIS IS WHAT THE toSessionUser FUNCTION RETURNS AS USER 🤔🤔🤔:", user);



  return {
    id: user.id,
    email,
    username,
    firstName,
    lastName,
    fullName,
    initials,
    age: Number.isFinite(ageNumber) && ageNumber > 0 ? ageNumber : null,
    university: text(meta.university) || null,
    occupation,
    occupationLabel: occupation === 'Other' && other ? other : occupation,
    emailConfirmed: Boolean(user.email_confirmed_at ?? user.confirmed_at),
    createdAt: user.created_at ?? null,
  };
}

// ── Pending signup ──────────────────────────────────────────────────
// When email confirmation is on, signUp returns a user but no session.
// We keep that user's public profile for this browser tab only, so the
// walkthrough and feed can greet them while they confirm their email.
// Never store tokens or passwords here.

const PENDING_KEY = 'bi:pending-user:v1';

export function stashPendingUser(user: SessionUser) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(user));
  } catch {
    /* storage blocked: the feed falls back to the sign-in redirect */
  }
}

export function readPendingUser(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function clearPendingUser() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* nothing to clear */
  }
}

// ── Walkthrough seen-state ──────────────────────────────────────────
// Namespaced by account id + version so a shared browser doesn't hide the
// walkthrough from a different account.

const onboardedKey = (userId: string) => `bi:onboarded:v1:${userId}`;

export function hasOnboarded(userId: string) {
  try {
    return localStorage.getItem(onboardedKey(userId)) === 'yes';
  } catch {
    return false;
  }
}

export function markOnboarded(userId: string) {
  try {
    localStorage.setItem(onboardedKey(userId), 'yes');
  } catch {
    /* storage blocked: they'll just see the walkthrough again */
  }
}

// The feed greets a new person once ("You're in"), until they dismiss it.
const wallSeenKey = (userId: string) => `bi:wall-seen:v1:${userId}`;

export function hasSeenWall(userId: string) {
  try {
    return localStorage.getItem(wallSeenKey(userId)) === 'yes';
  } catch {
    return false;
  }
}

export function markWallSeen(userId: string) {
  try {
    localStorage.setItem(wallSeenKey(userId), 'yes');
  } catch {
    /* storage blocked: they'll see the greeting again */
  }
}

/** Replay: brings back both the walkthrough and the first-visit greeting. */
export function resetOnboarded(userId: string) {
  try {
    localStorage.removeItem(onboardedKey(userId));
    localStorage.removeItem(wallSeenKey(userId));
  } catch {
    /* nothing to reset */
  }
}
