import { ErrorBoundary, reportCrash, setCrashReporter } from '../ui/ErrorBoundary';
import { useEffect, useState } from 'react';
import { hasOnlineHint } from '../online/client';
import { BriefingPanel, TapePanel } from './Companion';
import { GameProvider, prefs, useGame, type Mode } from './game';
import { NavProvider } from './nav';
import { Onboarding } from './Onboarding';
import { Shell } from './Shell';
import { LockScreen } from './LockScreen';
import { DEFAULT_SPLASH, Splash, type SplashStyle } from './Splash';
import { Title } from './Title';
import { PennEmblem } from '../ui/Icons';

type Stage = 'splash' | 'title' | 'onboard' | 'os';

/** Device-local time in the top-left corner, like a real phone, on screens before the home screen. */
function MiniClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
  return <div className="mini-clock num" aria-hidden="true">{time}</div>;
}

function Connecting({ text, error, onRetryDemo }: { text: string; error?: string; onRetryDemo?: () => void }) {
  return (
    <div className="connecting" role="status">
      <div>
        <PennEmblem size={56} />
        <p style={{ fontFamily: 'var(--font-serif)', fontSize: 22, margin: '12px 0 6px' }}>{text}</p>
        {error && <p className="note" style={{ color: 'var(--down)' }}>{error}</p>}
        {onRetryDemo && <button className="link-btn" onClick={onRetryDemo}>Play the offline demo instead</button>}
      </div>
    </div>
  );
}

function Phone() {
  const { state, mode, online, intent, switchMode, actions } = useGame();
  // Crash reports go to the feedback inbox (online), so a crash a player hits can be diagnosed.
  useEffect(() => {
    setCrashReporter((text, context) => { actions.sendFeedback('bug', text, context).catch(() => {}); });
    const onErr = (e: ErrorEvent) => { if (e.error) reportCrash(e.error, 'window'); };
    window.addEventListener('error', onErr);
    return () => { setCrashReporter(null); window.removeEventListener('error', onErr); };
  }, [actions]);
  const splashStyle = prefs.get<SplashStyle>('splash', DEFAULT_SPLASH);
  const skipSplash = splashStyle === 'off' || intent !== undefined;
  const [stage, setStage] = useState<Stage>(() => {
    if (!skipSplash) return 'splash';
    if (mode === 'local' && intent === 'demo') return state.player ? 'os' : 'onboard';
    return state.player ? 'os' : 'title';
  });
  const s = state.player?.settings;
  const motion = s?.reducedMotion === 'on' ? 'reduce-motion' : s?.reducedMotion === 'off' ? '' : 'motion-system';

  // Online: once signed in, the server decides whether we still need onboarding.
  useEffect(() => {
    if (mode !== 'online' || stage === 'splash' || !online) return;
    if (online.status === 'signedOut' && stage !== 'title') setStage('title');
    if (online.status === 'signedIn' && online.ready) {
      if (online.profileMissing && stage !== 'onboard') setStage('onboard');
      if (state.player && stage === 'title') setStage('os');
    }
  }, [mode, online, stage, state.player]);
  useEffect(() => { if (mode === 'local' && !state.player && stage === 'os') setStage('title'); }, [mode, state.player, stage]);
  // An invite link opened before signing in: take the citizen to the join screen once they're in.
  useEffect(() => {
    if (mode !== 'online' || stage !== 'os' || !state.player) return;
    const code = prefs.get<string>('pendingInvite', '');
    if (code && !window.location.hash.includes('/join/')) window.location.hash = `/app/richlist/join/${code}`;
  }, [mode, stage, state.player]);

  let content;
  if (stage === 'splash') {
    const done = () => setStage(state.player ? 'os' : 'title');
    content = splashStyle === 'lock'
      ? <LockScreen onUnlock={done} />
      : <Splash style={splashStyle as Exclude<SplashStyle, 'off' | 'lock'>} onDone={done} />;
  } else if (mode === 'online' && online && online.status === 'loading') {
    content = <Connecting text="Connecting to the Republic…" />;
  } else if (mode === 'online' && online && online.status === 'signedIn' && !online.ready) {
    content = <Connecting text="Opening your accounts…" error={online.error} onRetryDemo={online.error ? () => switchMode('local', 'demo') : undefined} />;
  } else if (stage === 'title' || (mode === 'online' && online?.status === 'signedOut')) {
    content = <Title onLocalDemo={() => setStage('onboard')} />;
  } else if (stage === 'onboard') {
    content = <Onboarding onDone={() => { window.location.hash = '/'; setStage('os'); }} onCancel={() => setStage('title')} />;
  } else if (state.player) {
    content = <Shell />;
  } else {
    content = <Connecting text="Opening your accounts…" error={online?.error} />;
  }

  return (
    <div className="phone">
      <div className={`screen ${motion}`} style={{ ['--text-scale' as string]: s?.textScale ?? 1 }}>
        <div className="notch" aria-hidden="true" />
        <ErrorBoundary resetKey={stage}>{content}</ErrorBoundary>
        {!(stage === 'os' && state.player) && <MiniClock />}
      </div>
    </div>
  );
}

function rememberInvite() {
  const m = /#\/app\/richlist\/join\/([A-Za-z0-9]{6})/.exec(window.location.hash);
  if (m) prefs.set('pendingInvite', m[1].toUpperCase());
  return !!m;
}

function initialMode(): Mode {
  if (rememberInvite()) return 'online';
  if (hasOnlineHint()) return 'online';
  return prefs.get<Mode>('mode', 'local');
}

export function App() {
  return (
    <GameProvider initialMode={initialMode()}>
      <NavProvider>
        <main className="stage">
          <div className="companion left"><BriefingPanel /></div>
          <h1 className="sr-only">JotOS — the phone of the Republic of Jottonia</h1>
          <Phone />
          <div className="companion right"><TapePanel /></div>
        </main>
      </NavProvider>
    </GameProvider>
  );
}
