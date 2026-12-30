import axios, { isAxiosError } from 'axios';
import { isAuthApiError } from '@supabase/supabase-js';

import { supabase } from '../lib/supabase';


// Lets us mark a request we've already tried twice.
declare module 'axios' {
  interface InternalAxiosRequestConfig {
    retried?: boolean;
  }
}


const api: ReturnType<typeof axios.create> = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000', // URL of backend server

  // timeout: 10000, // Set a timeout for requests (in milliseconds)

});


// ─────────────────────────────────────────────────────────────
// BEFORE EVERY REQUEST: add the login token
// The backend reads it to know who is asking. getSession() also swaps an
// expired token for a new one first.
// ─────────────────────────────────────────────────────────────

api.interceptors.request.use(async (request) => {

  if (!supabase) return request;

  const { data } = await supabase.auth.getSession();

  if (data.session) request.headers.set('Authorization', `Bearer ${data.session.access_token}`);

  return request;
});


// ─────────────────────────────────────────────────────────────
// AFTER A 401: get a new token and try once more
// If Supabase refuses to give a new token, the session is over, so we sign the
// user out. SessionContext hears that, and RequireSession shows the login page.
// ─────────────────────────────────────────────────────────────

api.interceptors.response.use(undefined, async (error) => {

  const request = isAxiosError(error) ? error.config : undefined;

  const tokenRefused = isAxiosError(error) && error.response?.status === 401 && request?.headers.has('Authorization');

  if (!supabase || !request || !tokenRefused || request.retried) throw error;

  const { data, error: refreshError } = await supabase.auth.refreshSession();

  if (!data.session) {

    // Only a clear "no" ends the session. A bad connection or a rate limit
    // (429) doesn't, because the session may still be fine.
    const sessionOver = isAuthApiError(refreshError) && [400, 401, 403].includes(refreshError.status);

    if (sessionOver) await supabase.auth.signOut({ scope: 'local' });

    throw error;
  }

  request.retried = true;

  return api.request(request);
});


export default api;
