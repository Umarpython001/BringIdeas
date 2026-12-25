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

  console.log('ABOUT TO fetchIdeas', wall, sort, cursor);

  const headers = await getAuthHeaders();

  const response = await api.get<IdeaPage>('/api/v1/ideas', {
    params: { wall, sort, cursor },   // axios leaves out cursor when it's undefined
    headers,
    timeout: 20_000,   // give up after 20 seconds, so the page can offer "Try again"
  });

  return response.data;
}


// ─────────────────────────────────────────────────────────────
// 4. POST AN IDEA
// POST /api/v1/ideas/new-idea
// ─────────────────────────────────────────────────────────────

export const IDEA_TAGS = [
  'Campus Life',
  'Tech',
  'Business',
  'Education',
  'Health',
  'Creative',
  'Social Impact',
  'Other',
] as const;   // same words as IdeaTag in backend/app/enums.py

export type IdeaTag = (typeof IDEA_TAGS)[number];

export interface NewIdea {
  title: string;
  body: string;
  tags: IdeaTag[];

  // Where the picture sits in the bucket. Left out when there's no picture.
  // The backend doesn't accept this field yet: it answers 422 until
  // IdeaCreate and the ideas table have an image_path.
  image_path?: string;
}


export async function createIdea(idea: NewIdea): Promise<Idea> {

  const headers = await getAuthHeaders();

  const response = await api.post<Idea>('/api/v1/ideas/new-idea', idea, {
    headers,
    timeout: 20_000,
  });

  return response.data;
}


// ─────────────────────────────────────────────────────────────
// 5. IDEA PICTURES
// The file goes straight from the browser to Supabase Storage.
// Our backend only ever gets the path.
// ─────────────────────────────────────────────────────────────

const IMAGE_BUCKET = 'idea-images';   // must exist in Supabase → Storage

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const IMAGE_TYPES = Object.keys(IMAGE_EXTENSIONS);

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;   // 5 MB


// Uploads the picture and returns its path: "<user id>/<random id>.jpg".
// The user id comes first so a storage rule can stop people writing into
// someone else's folder.
export async function uploadIdeaImage(file: File, userId: string): Promise<string> {

  if (!supabase) throw new Error("Supabase isn't set up.");

  const path = `${userId}/${crypto.randomUUID()}.${IMAGE_EXTENSIONS[file.type]}`;

  const { error } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type });

  if (error) throw error;

  return path;
}


// Cleans up a picture whose idea was turned down.
export async function removeIdeaImage(path: string): Promise<void> {

  if (!supabase) return;

  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);

  if (error) console.error('Could not remove the unused picture:', error);
}
