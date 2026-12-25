import { useEffect, useRef, useState } from 'react';

import { fetchIdeas } from '../../services/ideasService';
import type { Idea, IdeaSort } from '../../services/ideasService';


// ─────────────────────────────────────────────────────────────
// 1. TYPES
// ─────────────────────────────────────────────────────────────

// The filter buttons on the page.
export type FeedFilter = 'all' | 'hand' | 'machine';


// Everything Home.tsx gets back when it calls useFeed().
export interface Feed {
  status: 'loading' | 'ready' | 'failed';
  ideas: Idea[];
  retry: () => void;

  // Cursor pagination.
  hasMore: boolean;       // is there another page?
  loadingMore: boolean;   // is that page on its way?
  moreFailed: boolean;    // did the last try for that page fail?
  loadMore: () => void;   // go and get it

  // true = sample posters, stamped PREVIEW. false = real ideas.
  preview: boolean;
}


// The page says 'all', but the backend says 'Both'. This translates.
const WALL_FOR_FILTER = {
  all: 'Both',
  hand: 'Hand',
  machine: 'Machine',
} as const;


// ─────────────────────────────────────────────────────────────
// 2. THE HOOK
// ─────────────────────────────────────────────────────────────

// `sessionStatus` is here so the feed loads again when the user's login changes,
// e.g. they confirm their email in another tab and become signed in.

export function useFeed(filter: FeedFilter, sort: IdeaSort, sessionStatus: string): Feed {

  // --- What the feed remembers ---

  const [ideas, setIdeas] = useState<Idea[]>([]);

  const [status, setStatus] = useState<Feed['status']>('loading');

  const [tries, setTries] = useState(0);

  // The bookmark for the next page. null = no more pages.
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [loadingMore, setLoadingMore] = useState(false);

  const [moreFailed, setMoreFailed] = useState(false);

  // Goes up by 1 each time we start a new list (new filter, sort or retry).
  // Every request notes the number it started with. If the number has changed
  // by the time the answer arrives, that answer is old and we ignore it.
  const listNumber = useRef(0);

  // A lock for loading more. State only updates on the next redraw, so two
  // quick calls could get past `loadingMore`. A ref changes immediately.
  const moreLocked = useRef(false);


  // --- Get the first page ---
  // Runs when the page opens, and again when anything in the [list] at the
  // bottom changes.

  useEffect(() => {

    listNumber.current += 1;
    const myNumber = listNumber.current;


    async function loadIdeas() {

      setStatus('loading');
      setLoadingMore(false);
      setMoreFailed(false);
      moreLocked.current = false;

      try {
        const page = await fetchIdeas(WALL_FOR_FILTER[filter], sort);

        if (myNumber !== listNumber.current) return;

        setIdeas(page.items);
        setNextCursor(page.next_cursor);
        setStatus('ready');

      } catch (error) {

        if (myNumber !== listNumber.current) return;

        console.error('Could not load ideas:', error);
        setStatus('failed');
      }
    }


    loadIdeas();

  }, [filter, sort, tries, sessionStatus]);


  // --- "Try again" button ---
  // Changing `tries` makes the effect above run again.

  function retry() {
    setTries(tries + 1);
  }


  // --- Next page ---
  // Gets the next page and adds it to the end of the list. Home.tsx calls this
  // when the reader gets near the bottom.

  async function loadMore() {

    if (!nextCursor || moreLocked.current) return;

    moreLocked.current = true;

    const myNumber = listNumber.current;

    setLoadingMore(true);

    setMoreFailed(false);

    try {
      const page = await fetchIdeas(WALL_FOR_FILTER[filter], sort, nextCursor);

      if (myNumber !== listNumber.current) return;

      setIdeas([...ideas, ...page.items]);
      setNextCursor(page.next_cursor);

    } catch (error) {

      if (myNumber !== listNumber.current) return;

      console.error('Could not load more ideas:', error);

      // Home.tsx shows a "Try again" button when this is true.
      setMoreFailed(true);

    }

    setLoadingMore(false);
    moreLocked.current = false;
  }


  // --- Hand everything to Home.tsx ---

  return {
    status,
    ideas,
    retry,

    hasMore: nextCursor !== null,
    loadingMore,
    moreFailed,
    loadMore,

    preview: false,
  };
}
