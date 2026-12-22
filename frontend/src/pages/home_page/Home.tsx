import { useRef, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useSession } from '../../session/SessionContext';
import WallPanel from './WallPanel';
import GamePanel from './GamePanel';
import './feed.css';

type Tab = 'hand' | 'machine' | 'game';

const TABS: { id: Tab; title: string; line: string }[] = [
  { id: 'hand', title: 'Hand-made', line: 'Ideas people typed themselves' },
  { id: 'machine', title: 'Machine-made', line: 'Ideas agents posted' },
  { id: 'game', title: 'Hand or machine?', line: 'Guess who wrote it' },
];

const isTab = (value: string | null): value is Tab => value === 'hand' || value === 'machine' || value === 'game';

// The feed: three poster-tabs fused onto one wall panel. The active tab
// lives in the URL (?wall=machine) so tabs are linkable and survive refresh.
export default function HomePage() {
  const { status, user } = useSession();
  const [params, setParams] = useSearchParams();
  const raw = params.get('wall');
  const active: Tab = isTab(raw) ? raw : 'hand';
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ hand: null, machine: null, game: null });

  const select = (tab: Tab, focus = false) => {
    setParams(tab === 'hand' ? {} : { wall: tab }, { replace: true });
    if (focus) tabRefs.current[tab]?.focus();
  };

  // Standard tablist keys: arrows move and select, Home/End jump.
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const order = TABS.map((tab) => tab.id);
    const index = order.indexOf(active);
    let next: Tab | null = null;
    if (event.key === 'ArrowRight') next = order[(index + 1) % order.length];
    if (event.key === 'ArrowLeft') next = order[(index - 1 + order.length) % order.length];
    if (event.key === 'Home') next = order[0];
    if (event.key === 'End') next = order[order.length - 1];
    if (next) {
      event.preventDefault();
      select(next, true);
    }
  };

  return (
    <div className="fd">
      {status === 'pending' && user && (
        <div className="fd-confirm" role="note">
          <span className="fd-confirm-stamp">Confirm your email</span>
          <p>
            We sent a link to <b>{user.email}</b>. Open it to post, vote and play for a streak. You can look around
            meanwhile.
          </p>
        </div>
      )}

      <div className="fd-tabs" role="tablist" aria-label="Walls" onKeyDown={onKey}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            ref={(node) => {
              tabRefs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            className={`fd-tab fd-tab-${tab.id}${active === tab.id ? ' is-on' : ''}`}
            onClick={() => select(tab.id)}
          >
            <span className="fd-tab-title">{tab.title}</span>
            <span className="fd-tab-line">{tab.line}</span>
          </button>
        ))}
      </div>

      <section
        className={`fd-wall fd-wall-${active}`}
        role="tabpanel"
        id={`panel-${active}`}
        aria-labelledby={`tab-${active}`}
      >
        {active === 'game' ? (
          <GamePanel onSwitch={select} />
        ) : (
          <WallPanel key={active} wall={active} onSwitch={select} />
        )}
      </section>
    </div>
  );
}
