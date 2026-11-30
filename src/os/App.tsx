import { useEffect, useState } from 'react';
import { BriefingPanel, TapePanel } from './Companion';
import { GameProvider, prefs, useGame } from './game';
import { NavProvider } from './nav';
import { Onboarding } from './Onboarding';
import { Shell } from './Shell';
import { Splash, type SplashStyle } from './Splash';
import { Title } from './Title';

type Stage = 'splash' | 'title' | 'onboard' | 'os';

function Phone() {
  const { state } = useGame();
  const splashStyle = prefs.get<SplashStyle>('splash', 'orbit');
  const [stage, setStage] = useState<Stage>(splashStyle === 'off' ? (state.player ? 'os' : 'title') : 'splash');
  useEffect(() => { if (!state.player && stage === 'os') setStage('title'); }, [state.player, stage]);
  const s = state.player?.settings;
  const motion = s?.reducedMotion === 'on' ? 'reduce-motion' : s?.reducedMotion === 'off' ? '' : 'motion-system';
  return (
    <div className="phone">
      <div className={`screen ${motion}`} style={{ ['--text-scale' as string]: s?.textScale ?? 1 }}>
        <div className="notch" aria-hidden="true" />
        {stage === 'splash' && splashStyle !== 'off' && <Splash style={splashStyle} onDone={() => setStage(state.player ? 'os' : 'title')} />}
        {stage === 'title' && <Title onCitizen={() => setStage('onboard')} />}
        {stage === 'onboard' && <Onboarding onDone={() => { window.location.hash = '/'; setStage('os'); }} onCancel={() => setStage('title')} />}
        {stage === 'os' && state.player && <Shell />}
      </div>
    </div>
  );
}

export function App() {
  return (
    <GameProvider>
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
