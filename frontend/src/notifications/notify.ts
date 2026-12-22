// Global notifications: a tiny external store, so anything can raise a
// notification — React components (via useNotify) or plain modules such as
// services (via `notify` directly) — and one <NotificationViewport /> mounted
// at the app root renders them on every route.

export type NotificationTone = 'error' | 'warning' | 'success' | 'info';

export interface NotificationAction {
  label: string;
  /** Route to navigate to (handled by the viewport with react-router). */
  to?: string;
  onClick?: () => void;
}

export interface NotificationInput {
  tone?: NotificationTone;
  /** Short headline: what happened. */
  title: string;
  /** What to do next. */
  message?: string;
  action?: NotificationAction;
  /**
   * Milliseconds before auto-dismiss. Errors default to staying until the
   * person closes them; pass a number to override, or null to never expire.
   */
  duration?: number | null;
  /** Same id replaces an existing notification instead of stacking a copy. */
  id?: string;
}

export interface AppNotification extends Required<Pick<NotificationInput, 'title'>> {
  id: string;
  tone: NotificationTone;
  message?: string;
  action?: NotificationAction;
  duration: number | null;
  createdAt: number;
}

const DEFAULT_DURATION: Record<NotificationTone, number | null> = {
  error: null,
  warning: 9000,
  success: 5000,
  info: 6000,
};

const MAX_VISIBLE = 4;

let items: AppNotification[] = [];
const listeners = new Set<() => void>();
let counter = 0;

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNotifications() {
  return items;
}

export function dismiss(id: string) {
  const next = items.filter((item) => item.id !== id);
  if (next.length !== items.length) {
    items = next;
    emit();
  }
}

export function dismissAll() {
  items = [];
  emit();
}

function push(input: NotificationInput): string {
  const tone = input.tone ?? 'info';
  const id = input.id ?? `n${Date.now().toString(36)}${(counter++).toString(36)}`;
  const notification: AppNotification = {
    id,
    tone,
    title: input.title,
    message: input.message,
    action: input.action,
    duration: input.duration === undefined ? DEFAULT_DURATION[tone] : input.duration,
    createdAt: Date.now(),
  };
  // Replace in place when the id already exists, otherwise add to the end
  // and drop the oldest past the visible cap.
  const existing = items.findIndex((item) => item.id === id);
  if (existing >= 0) {
    items = items.map((item, index) => (index === existing ? notification : item));
  } else {
    items = [...items, notification].slice(-MAX_VISIBLE);
  }
  emit();
  return id;
}

type ToneShortcut = (input: Omit<NotificationInput, 'tone'>) => string;

export const notify = Object.assign(push, {
  error: ((input) => push({ ...input, tone: 'error' })) as ToneShortcut,
  warning: ((input) => push({ ...input, tone: 'warning' })) as ToneShortcut,
  success: ((input) => push({ ...input, tone: 'success' })) as ToneShortcut,
  info: ((input) => push({ ...input, tone: 'info' })) as ToneShortcut,
  dismiss,
  dismissAll,
});

/** Hook form for components; `notify` itself works anywhere. */
export function useNotify() {
  return notify;
}
