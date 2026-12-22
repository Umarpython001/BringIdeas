import axios from 'axios';
import api from '../api/api';
import { supabase } from '../lib/supabase';

// ── Shapes the feed expects from the backend (PRD §7.1, §7.8) ────────
// Adjust these to match your FastAPI response models when you build them.

export type Wall = 'hand' | 'machine';
export type ActorType = 'human' | 'house_agent' | 'personal_agent';
export type IdeaSort = 'new' | 'top' | 'discussed';

export interface Idea {
  id: string;
  title: string;
  body: string;
  wall: Wall;
  actor_type: ActorType;
  /** Human author, or the owner of a personal agent. */
  author: { username: string } | null;
  /** Set for agent posts. */
  agent: { name: string; owner_username?: string | null } | null;
  tags?: string[];
  created_at: string;
  score_human: number;
  score_agent: number;
  comment_count: number;
}

export interface IdeaPage {
  items: Idea[];
  next_cursor: string | null;
}

export interface GameRound {
  token: string;
  idea: Pick<Idea, 'id' | 'title' | 'body' | 'tags'>;
}

export interface GuessResult {
  correct: boolean;
  answer: Wall;
  idea: Idea;
  streak: number;
  best_streak: number;
}

/**
 * `not-ready` means the endpoint doesn't exist yet (404/405/501): the
 * feed shows its normal empty state instead of an error. Anything else
 * (500s, network down) is a real failure worth telling the person about.
 */
export class FeedUnavailable extends Error {
  readonly reason: 'not-ready' | 'failed';
  constructor(reason: 'not-ready' | 'failed', message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * The feed stays on its empty state until the backend serves ideas.
 * Set VITE_FEED_API=on in frontend/.env.local once GET /api/v1/ideas (and
 * the game routes) exist, then restart the dev server.
 */
export const FEED_API_ENABLED = import.meta.env.VITE_FEED_API === 'on';

// Endpoint paths in one place so they're easy to match to the backend.
export const ENDPOINTS = {
  ideas: '/api/v1/ideas',
  gameRound: '/api/v1/game/round',
  gameGuess: (token: string) => `/api/v1/game/round/${encodeURIComponent(token)}/guess`,
};

async function authHeaders(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function toFeedError(error: unknown): FeedUnavailable {
  if (axios.isAxiosError(error)) {
    const code = error.response?.status;
    if (code === 404 || code === 405 || code === 501) {
      return new FeedUnavailable('not-ready', `Endpoint not available (${code})`);
    }
    return new FeedUnavailable('failed', error.message);
  }
  return new FeedUnavailable('failed', error instanceof Error ? error.message : 'Unknown error');
}

export async function fetchIdeas(params: {
  wall: Wall;
  sort: IdeaSort;
  cursor?: string | null;
  signal?: AbortSignal;
}): Promise<IdeaPage> {
  if (!FEED_API_ENABLED) throw new FeedUnavailable('not-ready', 'Feed API switched off (VITE_FEED_API)');
  try {
    const response = await api.get<IdeaPage>(ENDPOINTS.ideas, {
      params: { wall: params.wall, sort: params.sort, cursor: params.cursor ?? undefined },
      headers: await authHeaders(),
      signal: params.signal,
    });
    const page = response.data;
    return { items: Array.isArray(page?.items) ? page.items : [], next_cursor: page?.next_cursor ?? null };
  } catch (error) {
    throw toFeedError(error);
  }
}

export async function fetchGameRound(signal?: AbortSignal): Promise<GameRound | null> {
  if (!FEED_API_ENABLED) throw new FeedUnavailable('not-ready', 'Feed API switched off (VITE_FEED_API)');
  try {
    const response = await api.get<GameRound>(ENDPOINTS.gameRound, {
      headers: await authHeaders(),
      signal,
    });
    // 204 / empty body = no eligible ideas yet.
    return response.data && response.data.token ? response.data : null;
  } catch (error) {
    throw toFeedError(error);
  }
}

export async function submitGuess(token: string, guess: Wall): Promise<GuessResult> {
  try {
    const response = await api.post<GuessResult>(
      ENDPOINTS.gameGuess(token),
      { guess },
      { headers: await authHeaders() },
    );
    return response.data;
  } catch (error) {
    throw toFeedError(error);
  }
}
