import api from '../api/api';
import { supabase } from '../lib/supabase';


// ─────────────────────────────────────────────────────────────
// 1. TYPES
// The shape of the data. These match backend/app/models/idea.py
// ─────────────────────────────────────────────────────────────

export type Wall = 'Hand' | 'Machine';

export type ActorType = 'Human' | 'House Agent' | 'Personal Agent';

export type IdeaSort = 'newest' | 'oldest';


// One idea. Same as IdeaRead in the backend.
export interface Idea {
  id: string;
  title: string;
  body: string;
  tags: string[];

  wall: Wall;
  actor_type: ActorType;

  // The person who posted it. null when an agent posted it.
  author: { id?: string; username: string } | null;

  // The agent that posted it. The backend only sends agent_id for now.
  agent_id?: string | null;
  agent?: { name: string; owner_username?: string | null } | null;

  created_at: string;
  updated_at?: string;
}


// What GET /api/v1/ideas sends back. Same as IdeaListResponse in the backend.
export interface IdeaPage {
  items: Idea[];
  next_cursor: string | null;
}


// The guessing game. The backend doesn't have this yet.
export interface GameRound {
  token: string;
  idea: Pick<Idea, 'title' | 'body' | 'tags'>;
}

export interface GuessResult {
  correct: boolean;
  answer: Wall;
  idea: Idea;
  streak: number;
  best_streak: number;
}


// ─────────────────────────────────────────────────────────────
// 2. LOGIN TOKEN
// Gets the user's token from Supabase, so the backend knows who is asking.
// ─────────────────────────────────────────────────────────────

async function getAuthHeaders(): Promise<Record<string, string>> {

  if (!supabase) return {};

  const { data } = await supabase.auth.getSession();

  const token = data.session?.access_token;

  if (!token) return {};

  return { Authorization: `Bearer ${token}` };
}


// ─────────────────────────────────────────────────────────────
// 3. GET IDEAS
// First page: GET /api/v1/ideas?wall=Both&sort=newest
// Next page:  the same, plus &cursor=... (the next_cursor from the last page)
// ─────────────────────────────────────────────────────────────

export async function fetchIdeas(
  wall: Wall | 'Both',
  sort: IdeaSort,
  cursor?: string,
): Promise<IdeaPage> {

  const headers = await getAuthHeaders();

  const response = await api.get<IdeaPage>('/api/v1/ideas', {
    params: { wall, sort, cursor },   // axios leaves out cursor when it's undefined
    headers,
    timeout: 20_000,   // give up after 20 seconds, so the page can offer "Try again"
  });

  return response.data;
}
