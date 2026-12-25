// Turns raw auth/network error messages into a notification that says what
// happened AND what to do next. Optionally points at the form field to fix.

export interface FriendlyError {
  title: string;
  message: string;
  field?: 'email' | 'password' | 'username';
}

export function friendlySignupError(raw: unknown): FriendlyError {
  const text = (raw instanceof Error ? raw.message : String(raw ?? '')).toLowerCase();

  if (text.includes('already registered') || text.includes('already been registered') || text.includes('user already exists')) {
    return {
      title: 'That email already has an account.',
      message: 'Sign in instead, or use a different email to sign up.',
      field: 'email',
    };
  }
  if (text.includes('database error saving new user') || text.includes('duplicate key') || text.includes('username')) {
    return {
      title: "We couldn't save your profile.",
      message: 'That username may already be taken. Try another one and sign up again.',
      field: 'username',
    };
  }
  if (text.includes('password')) {
    return {
      title: "That password won't work.",
      message: 'Use at least 8 characters, then try again.',
      field: 'password',
    };
  }
  if (text.includes('invalid') && text.includes('email')) {
    return {
      title: "That email doesn't look right.",
      message: 'Check it for typos and try again.',
      field: 'email',
    };
  }
  if (text.includes('rate limit') || text.includes('too many')) {
    return {
      title: 'Too many sign-up attempts.',
      message: 'Wait a minute, then try again.',
    };
  }
  if (text.includes('failed to fetch') || text.includes('network') || text.includes('load failed')) {
    return {
      title: "We couldn't reach BringIdeas.",
      message: 'Check your internet connection, then try again.',
    };
  }
  if (text.includes("reading 'auth'") || text.includes('supabase')) {
    return {
      title: "Sign-ups aren't connected in this build.",
      message: 'Add the Supabase keys to frontend/.env.local and restart the dev server.',
    };
  }
  return {
    title: "Your sign-up didn't go through.",
    message: 'Nothing was saved. Try again in a moment.',
  };
}


export function friendlySignInError(raw: unknown): FriendlyError {
  const text = (raw instanceof Error ? raw.message : String(raw ?? '')).toLowerCase();

  if (text.includes('invalid login credentials')) {

    return {
      title: 'Wrong email or password.',
      message: 'Check both and try again.',
      field: 'email',
    };
  }

  if (text.includes('email not confirmed')) {

    return {
      title: 'Confirm your email first.',
      message: 'Open the link we sent you, then sign in.',
      field: 'email',
    };
  }

  if (text.includes('rate limit') || text.includes('too many')) {

    return {
      title: 'Too many sign-in attempts.',
      message: 'Wait a minute, then try again.',
    };
  }

  if (text.includes('banned')) {

    return {
      title: 'This account is blocked.',
      message: "You can't sign in with it right now.",
    };
  }

  if (text.includes('failed to fetch') || text.includes('network') || text.includes('load failed')) {

    return {
      title: "We couldn't reach BringIdeas.",
      message: 'Check your internet connection, then try again.',
    };
  }

  if (text.includes("reading 'auth'") || text.includes('supabase')) {

    return {
      title: "Sign-in isn't connected in this build.",
      message: 'Add the Supabase keys to frontend/.env.local and restart the dev server.',
    };
  }

  // Anything we don't recognise.
  return {
    title: "We couldn't sign you in.",
    message: 'Try again in a moment.',
  };
}
