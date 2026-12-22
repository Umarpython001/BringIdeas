import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import {
  dismiss,
  getNotifications,
  subscribe,
  type AppNotification,
  type NotificationTone,
} from './notify';
import './notifications.css';

// Stamp words per tone: the label carries the meaning, the fill only echoes it.
const STAMP: Record<NotificationTone, string> = {
  error: "Didn't stick",
  warning: 'Heads up',
  success: 'Done',
  info: 'Note',
};

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function Slip({ item, index }: { item: AppNotification; index: number }) {
  const navigate = useNavigate();
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.duration);
  const startedAt = useRef(0);

  // Auto-dismiss that pauses while the slip is hovered or focused, so nobody
  // loses a message they're in the middle of reading.
  useEffect(() => {
    if (remaining.current === null) return;
    if (paused) return;
    startedAt.current = Date.now();
    const timer = window.setTimeout(() => dismiss(item.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      if (remaining.current !== null) {
        remaining.current = Math.max(800, remaining.current - (Date.now() - startedAt.current));
      }
    };
  }, [paused, item.id]);

  // A replaced notification (same id) restarts its clock.
  useEffect(() => {
    remaining.current = item.duration;
  }, [item.createdAt, item.duration]);

  const runAction = () => {
    if (!item.action) return;
    item.action.onClick?.();
    if (item.action.to) navigate(item.action.to);
    dismiss(item.id);
  };

  return (
    <li
      className={`nt-slip nt-${item.tone}`}
      style={{ ['--nt-i' as string]: index }}
      role={item.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Stamp overhangs the slip's top edge, like the poster stamps. */}
      <span className="nt-stamp">{STAMP[item.tone]}</span>
      <div className="nt-top">
        <p className="nt-title">{item.title}</p>
        <button
          type="button"
          className="nt-close"
          onClick={() => dismiss(item.id)}
          aria-label={`Dismiss: ${item.title}`}
        >
          <CloseIcon />
        </button>
      </div>
      {item.message && <p className="nt-msg">{item.message}</p>}
      {item.action && (
        <button type="button" className="nt-action" onClick={runAction}>
          {item.action.label}
        </button>
      )}
    </li>
  );
}

// Mounted once at the app root. Bottom-right on desktop, bottom edge on phones.
export default function NotificationViewport() {
  const items = useSyncExternalStore(subscribe, getNotifications, getNotifications);

  // Escape closes the newest slip — a quick way out from the keyboard.
  useEffect(() => {
    if (items.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        const newest = items[items.length - 1];
        if (newest) dismiss(newest.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items]);

  return (
    <section className="nt-viewport" aria-label="Notifications">
      <ol className="nt-list">
        {items.map((item, index) => (
          <Slip key={`${item.id}-${item.createdAt}`} item={item} index={index} />
        ))}
      </ol>
    </section>
  );
}
