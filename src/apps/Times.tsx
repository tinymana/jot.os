import { useEffect, useState, type CSSProperties } from 'react';
import { COMPANY_BY_TICKER, dayChange, formatPenn, LEGACY_SECTION, SECTORS, type NewsArticle } from '../engine';
import { useGame } from '../os/game';
import { useNav } from '../os/nav';
import type { AppProps } from '../os/registry';
import { AppHeader, Change, timeAgo } from '../ui/common';
import { FEATURE_BY_ID, FEATURES } from './timesFeatures';

const theme = {
  '--app-bg': '#f6f1e4', '--app-ink': '#1d1a14', '--app-accent': '#1d1a14', '--app-accent-ink': '#f6f1e4',
  '--app-card': '#efe8d6', '--app-card-2': '#e4dbc4', '--app-line': 'rgba(29,26,20,0.14)', '--app-muted': '#6b6452', '--sheet-bg': '#f6f1e4',
  '--up': '#11804f', '--down': '#b3261e', '--rumor': '#9a5a00',
} as CSSProperties;

const LABEL: Record<NewsArticle['label'], { text: string; cls: string }> = {
  confirmed: { text: 'CONFIRMED', cls: 'confirmed' }, rumor: { text: 'RUMOR · UNVERIFIED', cls: 'rumor' },
  denied: { text: 'DENIAL', cls: 'denied' }, brief: { text: 'MARKET BRIEF', cls: 'brief' }, notice: { text: 'EXCHANGE NOTICE', cls: 'notice' },
};

type Section = 'all' | 'wire' | 'markets' | 'economy' | keyof typeof SECTORS;

export default function Times({ sub }: AppProps) {
  const [view, id] = sub;
  return (
    <div className="app-scroll" style={{ ...theme, background: 'var(--app-bg)', color: 'var(--app-ink)' }}>
      {view === 'article' && id ? <Article id={id} /> : view === 'feature' && id ? <FeatureView id={id} /> : <Front />}
    </div>
  );
}

function Masthead() {
  const { now } = useGame();
  return (
    <div style={{ textAlign: 'center', padding: '4px 18px 10px', borderBottom: '3px double rgba(29,26,20,0.6)', margin: '0 18px' }}>
      <h1 tabIndex={-1} data-autofocus style={{ fontFamily: 'var(--font-display)', fontSize: '1.9em', margin: 0, letterSpacing: '0.04em' }}>The Jottonia Times</h1>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', marginTop: 4, color: 'var(--app-muted)' }}>
        <span>{new Date(now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
        <span>Price: 2 Spenn</span>
      </div>
    </div>
  );
}

function Front() {
  const { state, now } = useGame();
  const nav = useNav();
  const [sec, setSec] = useState<Section>('all');
  const read = new Set(state.player?.readArticles ?? []);
  // Top: everything except minor small-company stories, which go to the Wire.
  const isWire = (a: NewsArticle) => !a.major && a.tickers.length === 1 && ['small', 'micro', 'mid'].includes(COMPANY_BY_TICKER[a.tickers[0]]?.tier ?? '');
  const sectionOf = (a: NewsArticle) => LEGACY_SECTION[a.section] ?? a.section;
  const list = state.news.filter((a) => sec === 'all' ? !isWire(a) : sec === 'wire' ? isWire(a) : sectionOf(a) === sec).slice(0, 60);
  const [lead, ...rest] = list;
  const sections: { v: Section; l: string }[] = [
    { v: 'all', l: 'Top' }, { v: 'markets', l: 'Markets' }, { v: 'economy', l: 'Economy' }, { v: 'wire', l: 'Wire' },
    ...Object.entries(SECTORS).map(([k, s]) => ({ v: k as Section, l: s.short })),
  ];
  return (
    <>
      <Masthead />
      <div className="chips" role="tablist" aria-label="Sections" style={{ marginTop: 12 }}>
        {sections.map((s) => <button key={s.v} role="tab" className="chip" aria-selected={sec === s.v} onClick={() => setSec(s.v)}>{s.l}</button>)}
      </div>
      {!lead ? <div className="empty">No stories in this section yet.</div> : (
        <article className="section">
          <button onClick={() => nav.go(`/app/times/article/${lead.id}`)} style={{ all: 'unset', cursor: 'pointer', display: 'block' }}>
            <span className={`pill ${LABEL[lead.label].cls}`}>{LABEL[lead.label].text}</span>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.7em', lineHeight: 1.15, margin: '8px 0 6px' }}>{lead.headline}</h2>
            <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontStyle: 'italic', color: 'var(--app-muted)' }}>{lead.dek}</p>
            <p className="note">{timeAgo(lead.at, now)}{lead.tickers.length ? ` · ${lead.tickers.join(', ')}` : ''}{read.has(lead.id) ? ' · Read' : ''}</p>
          </button>
        </article>
      )}
      {sec === 'all' && FEATURES.map((f) => (
        <div key={f.id} className="section" style={{ marginTop: 0 }}>
          <button onClick={() => nav.go(`/app/times/feature/${f.id}`)} aria-label={`${f.kicker}: ${f.headline}`}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'center', width: '100%', boxSizing: 'border-box', padding: '10px 12px', background: 'var(--app-card)', borderRadius: 12, borderLeft: '4px solid #8a6a1f' }}>
            {f.image && <img src={f.image} alt="" aria-hidden="true" width={56} height={56} style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', flex: 'none' }} />}
            <span>
              <span style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: '#8a6a1f' }}>{f.kicker}</span>
              <span style={{ display: 'block', fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '1.1em', lineHeight: 1.2 }}>{f.headline}</span>
            </span>
          </button>
        </div>
      ))}
      <ul className="list" style={{ padding: '0 18px' }}>
        {rest.map((a) => (
          <li key={a.id}>
            <button className="row" style={{ alignItems: 'flex-start', opacity: read.has(a.id) ? 0.6 : 1 }} onClick={() => nav.go(`/app/times/article/${a.id}`)}>
              <span className="grow">
                <span className={`pill ${LABEL[a.label].cls}`} style={{ fontSize: 10 }}>{LABEL[a.label].text}</span>
                <span style={{ display: 'block', fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '1.05em', margin: '4px 0 2px', lineHeight: 1.25 }}>{a.headline}</span>
                <span className="t2" style={{ display: 'block' }}>{timeAgo(a.at, now)}{a.tickers.length ? ` · ${a.tickers.slice(0, 4).join(', ')}` : ''}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="note" style={{ padding: '0 18px' }}>All stories are fictional and generated from the same timeline that moves Jottonian markets. Rumors are labelled and may be false.</p>
    </>
  );
}

function Article({ id }: { id: string }) {
  const { state, now, actions } = useGame();
  const nav = useNav();
  const a = state.news.find((x) => x.id === id);
  useEffect(() => { if (a) actions.markRead(a.id).catch(() => {}); }, [a?.id]); // eslint-disable-line
  if (!a) return <><AppHeader back title="Story" /><div className="empty">This story has scrolled out of the archive.</div></>;
  const original = a.eventKind.startsWith('rumor_') ? state.news.find((x) => x.eventKind === 'rumor' && x.tickers[0] === a.tickers[0] && x.at < a.at) : null;
  return (
    <>
      <div style={{ padding: '0 10px' }}><button className="back-btn" onClick={() => nav.back()}>‹ The Times</button></div>
      <article className="section" style={{ marginTop: 0 }}>
        <span className={`pill ${LABEL[a.label].cls}`}>{LABEL[a.label].text}</span>
        <h1 tabIndex={-1} data-autofocus style={{ fontFamily: 'var(--font-serif)', fontSize: '1.9em', lineHeight: 1.12, margin: '10px 0 8px' }}>{a.headline}</h1>
        <p style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '1.1em', color: 'var(--app-muted)', margin: '0 0 8px' }}>{a.dek}</p>
        <p className="note" style={{ borderTop: '1px solid var(--app-line)', borderBottom: '1px solid var(--app-line)', padding: '8px 0' }}>
          By the Penn Street Desk · {new Date(a.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} ({timeAgo(a.at, now)})
        </p>
        {a.body.map((para, i) => <p key={i} style={{ fontFamily: 'var(--font-serif)', fontSize: '1.08em', lineHeight: 1.6 }}>{para}</p>)}
        {a.label === 'rumor' && <p className="card note" role="note">⚠ This is an unverified rumor. It may be confirmed or denied later. Trade at your own (fictional) risk.</p>}
        {original && <p className="note">Follow-up to: <button className="back-btn" style={{ display: 'inline', padding: 0 }} onClick={() => nav.go(`/app/times/article/${original.id}`)}>{original.headline}</button></p>}
      </article>
      {a.tickers.length > 0 && (
        <div className="section">
          <h2 className="section-title">Securities in this story</h2>
          <ul className="list">
            {a.tickers.filter((t) => COMPANY_BY_TICKER[t] && state.market.companies[t]).map((t) => {
              const c = COMPANY_BY_TICKER[t];
              return (
                <li key={t}>
                  <button className="row" onClick={() => nav.go(`/app/robinu/stock/${t}`)}>
                    <span className="grow"><strong>{t}</strong> <span className="t2">{c.name}</span></span>
                    <span className="num">{formatPenn(state.market.companies[t].price)}</span>
                    <Change pct={dayChange(state.market, t).pct} />
                    <span className="pill" style={{ background: '#1d1a14', color: '#f6f1e4' }}>Trade ›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}

function FeatureView({ id }: { id: string }) {
  const nav = useNav();
  const f = FEATURE_BY_ID[id];
  if (!f) return <><AppHeader back title="Story" /><div className="empty">This story has scrolled out of the archive.</div></>;
  return (
    <>
      <div style={{ padding: '0 10px' }}><button className="back-btn" onClick={() => nav.back()}>‹ The Times</button></div>
      <article className="section" style={{ marginTop: 0 }}>
        <span className="pill" style={{ background: '#8a6a1f', color: '#f6f1e4' }}>{f.kicker}</span>
        <h1 tabIndex={-1} data-autofocus style={{ fontFamily: 'var(--font-serif)', fontSize: '1.9em', lineHeight: 1.12, margin: '10px 0 8px' }}>{f.headline}</h1>
        <p style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '1.1em', color: 'var(--app-muted)', margin: '0 0 8px' }}>{f.dek}</p>
        {f.image && <img src={f.image} alt="The Andersen Monument in Founders’ Square" style={{ width: '100%', borderRadius: 10, margin: '6px 0' }} />}
        <p className="note" style={{ borderTop: '1px solid var(--app-line)', borderBottom: '1px solid var(--app-line)', padding: '8px 0' }}>By the Culture Desk · Founders’ Square</p>
        {f.body.map((para, i) => <p key={i} style={{ fontFamily: 'var(--font-serif)', fontSize: '1.08em', lineHeight: 1.6 }}>{para}</p>)}
        <p className="note">{f.footnote}</p>
      </article>
    </>
  );
}
