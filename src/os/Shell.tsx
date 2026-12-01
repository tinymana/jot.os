import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatCountdown, formatPenn, formatPct, playerNetWorth } from '../engine';
import { Icon } from '../ui/Icons';
import { timeAgo } from '../ui/common';
import { prefs, useGame } from './game';
import { useNav } from './nav';
import { APP_BY_ID, APPS, type AppDef } from './registry';
import { artWallpaperUrl } from './artWallpapers';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { useCustomWallpaper } from './wallpaper';
import { SeasonRecap } from './SeasonRecap';

const KEEP_ALIVE = 4;

/** App icons from src/assets/apps/<id>.(png|webp) replace the drawn tiles (docs/ART_LIST.md). */
const APP_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/apps/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>)
    .map(([path, url]) => [path.split('/').pop()!.replace(/\.[a-z]+$/, ''), url]),
);

function useClock(now: number) {
  const d = new Date(now);
  return {
    time: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, ''),
    date: d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }),
  };
}

function StatusBar({ ink, bg, onToggle, unread }: { ink?: string; bg?: string; onToggle: () => void; unread: number }) {
  const { now } = useGame();
  const { time } = useClock(now);
  return (
    <button className="statusbar" style={{ ['--status-ink' as string]: ink, background: bg }} onClick={onToggle}
      aria-label={`${time}. Notification center${unread ? `, ${unread} unread` : ''}`}>
      <span className="num">{time}</span>
      <span className="icons" aria-hidden="true">
        <span className="carrier">JOTNET</span>
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2.5" width="3" height="9.5" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="27" height="13" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity="0.5" /><rect x="2" y="2" width="18" height="9" rx="2" fill="currentColor" /><rect x="24.5" y="4" width="2" height="5" rx="1" fill="currentColor" opacity="0.5" /></svg>
        {unread > 0 && <span style={{ width: 7, height: 7, borderRadius: 4, background: '#ff3b30' }} />}
      </span>
    </button>
  );
}

function Home({ open }: { open: (app: AppDef) => void }) {
  const { state, now } = useGame();
  const p = state.player!;
  const nw = playerNetWorth(state);
  const ret = nw.total / state.config.startingCash - 1;
  const left = state.season.endMs - now;
  const [lockedApp, setLockedApp] = useState<AppDef | null>(null);
  const tut = p.tutorial;
  const steps = [
    { k: 'read_news', label: 'Read a story in the Jottonia Times' },
    { k: 'trade', label: 'Make a trade on Robin U' },
    { k: 'buy_chain', label: 'Buy a 24-Karat Gold Chain' },
    { k: 'rich_list', label: 'Check your rank on the Rich List' },
  ];
  const done = steps.filter((s) => tut[s.k]).length;
  const unreadNews = state.news.filter((a) => a.major && !p.readArticles.includes(a.id) && a.at > now - 6 * 3600_000).length;
  const badges: Record<string, number> = { times: Math.min(unreadNews, 9) };
  const grid = APPS.filter((a) => !a.dock && a.availability === 'mvp');
  const later = APPS.filter((a) => a.availability === 'later');
  const dock = APPS.filter((a) => a.dock);
  const [folderOpen, setFolderOpen] = useState(false);
  const tile = (a: AppDef) => (
    <button key={a.id} className={`app-icon ${a.availability === 'later' ? 'locked' : ''}`}
      onClick={() => (a.availability === 'mvp' ? open(a) : setLockedApp(a))}
      aria-label={`${a.name}${a.availability === 'later' ? ' (coming later)' : ''}${badges[a.id] ? `, ${badges[a.id]} new` : ''}`}>
      <span className="tile" style={{ background: a.tile, color: a.tileInk ?? '#fff' }}>
        {APP_ICONS[a.id] && a.availability !== 'later'
          ? <img src={APP_ICONS[a.id]} alt="" aria-hidden="true" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
          : <Icon name={a.availability === 'later' ? 'lock' : a.icon} size={30} weight={1.7} />}
        {badges[a.id] ? <span className="badge">{badges[a.id]}</span> : null}
      </span>
      <span className="label">{a.name}</span>
    </button>
  );
  return (
    <div className="home">
      <div className="home-scroll">
      <BetaNotice onFeedback={() => open(APP_BY_ID.settings)} />
      <div className="widgets">
        <button className="widget" onClick={() => open(APP_BY_ID.robinu)} aria-label={`Net worth ${formatPenn(nw.total)}, ${formatPct(ret)} this season. Open Robin U.`}>
          <span className="w-label">Net worth</span>
          <span className="w-big num">{formatPenn(nw.total, { compact: true })}</span>
          <span className={`w-sub num ${ret > 0 ? 'up' : ret < 0 ? 'down' : ''}`}>{formatPct(ret)} this round · Fame {p.fame}</span>
        </button>
        <button className="widget" onClick={() => open(APP_BY_ID.richlist)} aria-label={`Round ends in ${formatCountdown(left)}. Open Rich List.`}>
          <span className="w-label">Round ends</span>
          <span className="w-big num" style={{ fontSize: '1.2em' }}>{formatCountdown(left)}</span>
          <span className="w-sub">{new Date(state.season.endMs).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · resets for all</span>
        </button>
        {done < steps.length ? (
          <button className="widget wide" onClick={() => open(APP_BY_ID[!tut.read_news ? 'times' : !tut.trade ? 'robinu' : !tut.buy_chain ? 'jotazon' : 'richlist'])}>
            <span className="w-label">Your first day in Jottonia · {done}/{steps.length}</span>
            <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0', fontSize: 13, display: 'grid', gap: 4 }}>
              {steps.map((s) => <li key={s.k} style={{ opacity: tut[s.k] ? 0.55 : 1, textDecoration: tut[s.k] ? 'line-through' : 'none' }}>{tut[s.k] ? '✓' : '○'} {s.label}</li>)}
            </ul>
          </button>
        ) : (
          <button className="widget wide" onClick={() => open(APP_BY_ID.times)}>
            <span className="w-label">Jottonia Times · Top story</span>
            <span style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 700, margin: '6px 0' }}>{state.news[0]?.headline}</span>
            <span className="w-sub">{state.news[0] ? timeAgo(state.news[0].at, now) : ''}</span>
          </button>
        )}
      </div>
      <div className="grid" role="group" aria-label="Apps">
        {grid.map(tile)}
        <button className="app-icon" onClick={() => setFolderOpen(true)} aria-label={`Coming Soon folder, ${later.length} apps`}>
          <span className="tile folder-tile">{later.slice(0, 4).map((a) => <i key={a.id} style={{ background: a.tile }} />)}</span>
          <span className="label">Coming Soon</span>
        </button>
      </div>
      <div className="page-dots" aria-hidden="true"><span className="on" /><span /></div>
      </div>
      {folderOpen && (
        <div className="folder overlay" style={{ background: 'rgba(0,0,0,0.35)' }} onClick={() => setFolderOpen(false)}>
          <div className="folder-box" role="dialog" aria-label="Coming Soon" onClick={(e) => e.stopPropagation()}>
            <h3>Coming Soon</h3>
            <div className="grid">{later.map(tile)}</div>
            <p className="note" style={{ textAlign: 'center', marginBottom: 0 }}>Planned for after the core economy is approved.</p>
          </div>
        </div>
      )}
      <nav className="dock" aria-label="Dock">{dock.map(tile)}</nav>
      {lockedApp && (
        <div className="overlay shade" style={{ display: 'grid', placeItems: 'center', padding: 30 }} onClick={() => setLockedApp(null)}>
          <div className="card" role="alertdialog" aria-label={`${lockedApp.name} is coming later`} style={{ background: '#141b33', textAlign: 'center' }}>
            <span className="tile" style={{ width: 64, height: 64, borderRadius: 16, display: 'inline-grid', placeItems: 'center', background: lockedApp.tile, color: '#fff' }}><Icon name={lockedApp.icon} size={32} /></span>
            <h3 style={{ margin: '12px 0 4px' }}>{lockedApp.name}</h3>
            <p className="note">{lockedApp.teaser}</p>
            <p className="note">Under construction by the Ministry of Future Features. Not part of the current build.</p>
            <button className="btn small" autoFocus onClick={() => setLockedApp(null)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

function NotificationCenter({ onClose }: { onClose: () => void }) {
  const { state, now, actions } = useGame();
  const nav = useNav();
  const { time, date } = useClock(now);
  useEffect(() => () => { actions.markNotificationsRead().catch(() => {}); }, [actions]);
  return (
    <div className="overlay shade" role="dialog" aria-modal="true" aria-label="Notification center">
      <div className="nc">
        <h2 aria-hidden="true">{time}</h2>
        <div className="date">{date}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 6px 10px' }}>
          <strong>Notifications</strong>
          <button className="btn small secondary" onClick={onClose} autoFocus>Close</button>
        </div>
        {state.notifications.length === 0 && <div className="empty">Nothing yet. Trades, dividends, big news and achievements show up here.</div>}
        {state.notifications.slice(0, 60).map((n) => (
          <button key={n.id} className={`nc-item ${n.read ? '' : 'unread'}`} onClick={() => { onClose(); if (n.link) nav.go(n.link); }}>
            <Icon name={n.kind === 'fill' ? 'chart' : n.kind === 'dividend' ? 'coin' : n.kind === 'news' ? 'news' : n.kind === 'achievement' ? 'trophy' : n.kind === 'alert' ? 'bell' : 'calendar'} size={22} style={{ color: 'var(--gold-400)', flex: 'none', marginTop: 2 }} />
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: '0.9em' }}>{n.title}</span>
              <span style={{ display: 'block', fontSize: '0.85em', color: 'var(--ink-2)' }}>{n.body}</span>
            </span>
            <span className="when">{timeAgo(n.at, now)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Switcher({ recents, onPick, onClose, onKill }: { recents: string[]; onPick: (id: string) => void; onClose: () => void; onKill: (id: string) => void }) {
  return (
    <div className="overlay shade" role="dialog" aria-modal="true" aria-label="Open apps" onClick={onClose}>
      {recents.length === 0 ? <div className="empty" style={{ paddingTop: 300 }}>No open apps.</div> : (
        <div className="switcher" onClick={(e) => e.stopPropagation()}>
          {[...recents].reverse().map((id) => {
            const a = APP_BY_ID[id];
            return (
              <div key={id} className="switch-card" style={{ background: a.tile }}>
                <div className="head"><Icon name={a.icon} size={18} />{a.name}
                  <button className="close" aria-label={`Close ${a.name}`} onClick={() => onKill(id)}>×</button>
                </div>
                <button onClick={() => onPick(id)} style={{ flex: 1, background: 'none', border: 0, cursor: 'pointer', color: 'inherit', display: 'grid', placeItems: 'center' }} aria-label={`Switch to ${a.name}`}>
                  <Icon name={a.icon} size={64} weight={1.2} style={{ opacity: 0.5 }} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Banner() {
  const { state, now } = useGame();
  const nav = useNav();
  const latest = state.notifications[0];
  const seen = useRef<string | null>(latest?.id ?? null);
  const [shown, setShown] = useState<typeof latest | null>(null);
  const s = state.player?.settings;
  useEffect(() => {
    if (!latest || latest.id === seen.current) return;
    seen.current = latest.id;
    const hour = new Date(now).getHours();
    const quiet = s?.quietHours && (hour >= 22 || hour < 8);
    if (!s?.banners || quiet || latest.read) return;
    setShown(latest);
    const t = window.setTimeout(() => setShown(null), 4500);
    return () => window.clearTimeout(t);
  }, [latest, s, now]);
  if (!shown) return null;
  return (
    <button className="banner" role="status" onClick={() => { setShown(null); if (shown.link) nav.go(shown.link); }}>
      <span className="tile" style={{ width: 36, height: 36, borderRadius: 9, display: 'grid', placeItems: 'center', background: 'var(--gold-grad)', color: '#1a1306', flex: 'none' }}><Icon name="bell" size={20} /></span>
      <span style={{ minWidth: 0 }}><span className="b-title" style={{ display: 'block' }}>{shown.title}</span><span className="b-body">{shown.body}</span></span>
    </button>
  );
}

export function Shell() {
  const { state } = useGame();
  const nav = useNav();
  const [nc, setNc] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  const lastSub = useRef<Record<string, string[]>>({});
  const seg = nav.segments;
  const activeId = seg[0] === 'app' && APP_BY_ID[seg[1]]?.availability === 'mvp' ? seg[1] : null;
  if (activeId) lastSub.current[activeId] = seg.slice(2);

  useEffect(() => {
    if (!activeId) return;
    setRecents((r) => [...r.filter((x) => x !== activeId), activeId].slice(-6));
    const t = window.setTimeout(() => (document.querySelector(`[data-app="${activeId}"] [data-autofocus]`) as HTMLElement | null)?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(t);
  }, [activeId, seg.length]);

  const open = useCallback((a: AppDef) => {
    const sub = lastSub.current[a.id] ?? [];
    // Resuming on an inner screen: put the app's first screen underneath it in history, so both our Back button
    // and the phone's own back gesture step back inside the app instead of closing it.
    nav.go(`/app/${a.id}`);
    if (sub.length) nav.go(`/app/${a.id}/${sub.join('/')}`);
  }, [nav]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') {
        if (nc) setNc(false);
        else if (switcher) setSwitcher(false);
        else if (tag !== 'INPUT') nav.back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nc, switcher, nav]);

  const unread = state.notifications.filter((n) => !n.read).length;
  const mounted = useMemo(() => recents.slice(-KEEP_ALIVE), [recents]);
  const active = activeId ? APP_BY_ID[activeId] : null;
  const custom = useCustomWallpaper();
  const chosen = state.player?.settings.wallpaper ?? 'gold-coast';
  // 'custom' is a device-local photo; on a device without it, fall back to the default wallpaper.
  const artUrl = artWallpaperUrl(chosen);
  const wallpaper = (chosen === 'custom' && !custom) || (chosen.startsWith('art-') && !artUrl) ? 'gold-coast' : chosen;

  return (
    <div className={`screen-inner wall-${wallpaper}`} style={{ position: 'absolute', inset: 0, ...(wallpaper === 'custom' && custom ? { backgroundImage: `url(${custom})` } : artUrl ? { background: `#05060f center / cover no-repeat url(${artUrl})` } : {}) }}>
      <StatusBar ink={active?.statusInk} bg={active?.statusBg} onToggle={() => setNc((v) => !v)} unread={unread} />
      <div {...({ inert: activeId || nc || switcher ? '' : undefined } as object)} aria-hidden={activeId || nc || switcher ? true : undefined}>
        <Home open={open} />
      </div>
      <div className="app-layer" hidden={!activeId}>
        {mounted.map((id) => {
          const a = APP_BY_ID[id];
          const C = a.component!;
          return (
            <section key={id} className="app-window" data-app={id} hidden={id !== activeId} aria-label={a.name}
              onScroll={(e) => { if (e.currentTarget.scrollTop) e.currentTarget.scrollTop = 0; }}>
              <ErrorBoundary label={a.name} resetKey={id === activeId ? seg.join('/') : id} onHome={() => nav.home()}>
                <Suspense fallback={<div className="empty" style={{ paddingTop: 140 }}>Opening {a.name}…</div>}>
                  <C sub={id === activeId ? seg.slice(2) : (lastSub.current[id] ?? [])} />
                </Suspense>
              </ErrorBoundary>
            </section>
          );
        })}
      </div>
      <Banner />
      <SeasonRecap />
      {nc && <NotificationCenter onClose={() => setNc(false)} />}
      {switcher && (
        <Switcher recents={recents} onClose={() => setSwitcher(false)}
          onPick={(id) => { setSwitcher(false); open(APP_BY_ID[id]); }}
          onKill={(id) => { setRecents((r) => r.filter((x) => x !== id)); delete lastSub.current[id]; if (id === activeId) nav.home(); }} />
      )}
      <nav className="navbar" aria-label="System navigation">
        <button onClick={() => { setNc(false); setSwitcher(false); nav.back(); }} aria-label="Back" disabled={!activeId && !nc && !switcher}><Icon name="back" size={18} /></button>
        <button className="home-pill" onClick={() => { setNc(false); setSwitcher(false); nav.home(); }} aria-label="Home"><span /></button>
        <button onClick={() => { setNc(false); setSwitcher((v) => !v); }} aria-label="Open apps" aria-expanded={switcher}><Icon name="recents" size={18} /></button>
      </nav>
    </div>
  );
}

/** One-time Friends Beta welcome on the home screen. */
function BetaNotice({ onFeedback }: { onFeedback: () => void }) {
  const [seen, setSeen] = useState(() => prefs.get<boolean>('betaNoticeSeen', false));
  if (seen) return null;
  const dismiss = () => { prefs.set('betaNoticeSeen', true); setSeen(true); };
  return (
    <div className="widget wide beta-notice" role="note" aria-label="Friends Beta notice">
      <span className="beta-pill">FRIENDS BETA</span>
      <p style={{ margin: '8px 0 10px', lineHeight: 1.4 }}>Welcome to the beta! Things may change, break or reset while we tune the game. Spenn is fictional — no real money, ever.</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn small" onClick={() => { dismiss(); onFeedback(); }}>Send feedback</button>
        <button className="btn small secondary" onClick={dismiss}>Got it</button>
      </div>
    </div>
  );
}
