import { describe, expect, it } from 'vitest';
import { friendlySignInError, friendlySignupError } from './authErrors';


describe('friendlySignInError', () => {

  it.each([
    ['Invalid login credentials', 'Wrong email or password.'],
    ['Email not confirmed', 'Confirm your email first.'],
    ['Request rate limit reached', 'Too many sign-in attempts.'],
    ['Failed to fetch', "We couldn't reach BringIdeas."],
    ['Something nobody expected', "We couldn't sign you in."],
  ])('%s', (supabaseMessage, title) => {

    expect(friendlySignInError(new Error(supabaseMessage)).title).toBe(title);
  });


  it('never says which of the two was wrong', () => {

    const error = friendlySignInError(new Error('Invalid login credentials'));

    expect(error.title).toContain('email or password');
  });
});


describe('friendlySignupError', () => {

  it('points at the email field when the email is taken', () => {

    const error = friendlySignupError(new Error('User already registered'));

    expect(error.field).toBe('email');
  });


  it('still gives a message when there is no error object', () => {

    expect(friendlySignupError(undefined).title).toBe("Your sign-up didn't go through.");
  });
});
