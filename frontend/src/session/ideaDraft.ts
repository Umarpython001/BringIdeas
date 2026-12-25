import type { IdeaTag } from '../services/ideasService';

// Keeps a half-written idea safe if the session ends or the page reloads.
// It lives in this browser tab only, and signing out deletes it.
// The user id is saved too, so nobody else can get your draft back.

const DRAFT_KEY = 'bi:idea-draft:v1';

export interface IdeaDraft {
  userId: string;
  title: string;
  body: string;
  tags: IdeaTag[];
}


export function saveDraft(draft: IdeaDraft) {

  try {

    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

  } catch {
    /* storage blocked: the form still works, it just won't be remembered */
  }
}


export function readDraft(userId: string | undefined): IdeaDraft | null {

  try {

    const raw = sessionStorage.getItem(DRAFT_KEY);

    const draft = raw ? (JSON.parse(raw) as IdeaDraft) : null;

    return draft && draft.userId === userId ? draft : null;

  } catch {

    return null;
  }
}


export function clearDraft() {

  try {

    sessionStorage.removeItem(DRAFT_KEY);

  } catch {
    /* nothing to clear */
  }
}
