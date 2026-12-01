import { useEffect, useMemo, useState } from 'react';
import emeraldSrc from '../assets/splash-emerald.webp';
import neonSrc from '../assets/splash-neon.webp';
import orbitSrc from '../assets/splash-orbit.webp';
import { Icon, PennEmblem } from '../ui/Icons';
import { FAQ, FEATURES, ROADMAP, type Status } from './content';
import { parsePost, type Post } from './markdown';

const raw = import.meta.glob('../../devlog/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const POSTS: Post[] = Object.entries(raw)
  .filter(([p]) => !p.endsWith('README.md'))
  .map(([p, s]) => parsePost(p, s))
  .sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));

const STATUS_LABEL: Record<Status, string> = { live: 'Playable now', building: 'In development', planned: 'Planned', idea: 'Future idea' };

const GALLERY = [
  { src: 'art/jottonia-panorama.webp', alt: 'Jottonia key art: marble columns frame a sunset harbour with a capitol dome, skyline, superyacht and airship; a lion statue in sunglasses rests on gold bars.', caption: 'Jottonia key art' },
  { src: neonSrc, alt: 'JotOS start screen: glowing laurel P app icon (original currency mark), JotOS wordmark, Invest, Bank, Lifestyle and Jottonia icons, and a Press Enter to Begin button.', caption: 'Start screen · Neon' },
  { src: orbitSrc, alt: 'JotOS splash: gold JotOS wordmark above a glowing sunrise over the night side of a planet.', caption: 'Boot splash · Orbit' },
  { src: emeraldSrc, alt: 'JotOS splash: gold JotOS wordmark and laurel P emblem (original currency mark) on deep emerald.', caption: 'Boot splash · Emerald' },
  { src: 'art/concept-title.webp', alt: 'Title screen concept: Jottonia harbour at sunset with gold JotOS title and Become a Citizen button.', caption: 'Title screen concept' },
];

function useHash() {
  const [h, setH] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setH(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return h;
}

function PostView({ post }: { post: Post }) {
  useEffect(() => { window.scrollTo({ top: 0 }); document.title = `${post.title} · JotOS Dev Notes`; }, [post]);
  return (
    <main className="wrap post">
      <a className="link" href="#notes">← All dev notes</a>
      <p className="eyebrow">{new Date(`${post.date}T12:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })} · {post.author}</p>
      <h1>{post.title}</h1>
      <div className="tags">{post.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
      <article className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      <a className="btn-gold" href="play/">Play JotOS</a>
    </main>
  );
}

export function Site() {
  const hash = useHash();
  const [tag, setTag] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const tags = useMemo(() => [...new Set(POSTS.flatMap((p) => p.tags))].sort(), []);
  const postSlug = /^#\/notes\/(.+)$/.exec(hash)?.[1];
  const post = postSlug ? POSTS.find((p) => p.slug === decodeURIComponent(postSlug)) : undefined;
  useEffect(() => { if (!post) document.title = 'JotOS · The Investor’s Republic'; }, [post]);

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="JotOS home"><PennEmblem size={30} /><span>JotOS</span></a>
        <nav aria-label="Site">
          <a href="#features">Features</a><a href="#roadmap">Roadmap</a><a href="#notes">Dev Notes</a><a href="#faq">FAQ</a>
        </nav>
        <a className="btn-gold small" href="play/">Play</a>
      </header>

      {post ? <PostView post={post} /> : (
        <main id="top">
          <section className="hero">
            <img src="art/jottonia-panorama.webp" alt={GALLERY[0].alt} width={1672} height={941} />
            <div className="hero-copy wrap">
              <p className="eyebrow">A Tiny Mana Studios game · Friends Beta</p>
              <h1>Become somebody in the Investor&rsquo;s Republic.</h1>
              <p className="lede">JotOS is the phone of Jottonia — a fictional nation where you read the news, trade satirical stocks, buy absurd luxuries and race your friends up the monthly Rich List. On the 1st of every month everyone starts equal again — and every round counts toward the Top 100 All-Time BallerJottonians.</p>
              <div className="cta">
                <a className="btn-gold" href="play/">Play the demo</a>
                <a className="btn-ghost" href="#notes">Read the dev notes</a>
              </div>
              <p className="fine">Online season now open · sign in or play as a guest · Spenn is fictional and has no real-world value.</p>
            </div>
          </section>

          <section id="features" className="wrap">
            <h2>Inside JotOS</h2>
            <p className="sub">Built to be enjoyable in a two-minute check-in or a long trading session.</p>
            <div className="cards">
              {FEATURES.map((f) => (
                <article key={f.title} className="feature">
                  <span className="ico"><Icon name={f.icon} size={26} /></span>
                  <span className={`status s-${f.status}`}>{STATUS_LABEL[f.status]}</span>
                  <h3>{f.title}</h3>
                  <p>{f.body}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="wrap loop">
            <h2>The loop</h2>
            <ol>
              {['Receive your Ꞩ1,000,000 citizen grant', 'Read the Jottonia Times', 'Make an investment on Robin U', 'Buy something ridiculous on Jotazon', 'Watch your net worth and fame move', 'Climb the Rich List before the round ends'].map((s, i) => (
                <li key={s}><span className="n">{i + 1}</span>{s}</li>
              ))}
            </ol>
          </section>

          <section id="roadmap" className="wrap">
            <h2>Roadmap</h2>
            <div className="roadmap">
              {ROADMAP.map((r) => (
                <article key={r.phase} className={`phase s-${r.status}`}>
                  <p className="eyebrow">{r.phase}</p>
                  <h3>{r.title}</h3>
                  <span className={`status s-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                  <ul>{r.items.map((i) => <li key={i}>{i}</li>)}</ul>
                </article>
              ))}
            </div>
          </section>

          <section id="notes" className="wrap">
            <h2>Dev Notes</h2>
            <p className="sub">Progress reports from the Ministry of Game Development.</p>
            {tags.length > 1 && (
              <div className="tagbar" role="group" aria-label="Filter by tag">
                <button aria-pressed={tag === null} onClick={() => setTag(null)}>All</button>
                {tags.map((t) => <button key={t} aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
              </div>
            )}
            <div className="notes">
              {POSTS.filter((p) => !tag || p.tags.includes(tag)).map((p) => (
                <a key={p.slug} className="note-card" href={`#/notes/${p.slug}`}>
                  <p className="eyebrow">{p.date}</p>
                  <h3>{p.title}</h3>
                  <p>{p.summary}</p>
                  <div className="tags">{p.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
                </a>
              ))}
              {POSTS.length === 0 && <p className="sub">No notes yet.</p>}
            </div>
          </section>

          <section className="wrap">
            <h2>Gallery</h2>
            <p className="sub">Concept art and splash screens (provisional, pending rights review).</p>
            <div className="gallery">
              {GALLERY.map((g, i) => (
                <button key={g.src} onClick={() => setLightbox(i)} aria-label={`View ${g.caption}`}>
                  <img src={g.src} alt={g.alt} loading="lazy" />
                  <span>{g.caption}</span>
                </button>
              ))}
            </div>
          </section>

          <section id="faq" className="wrap">
            <h2>FAQ</h2>
            {FAQ.map((f) => <details key={f.q} className="faq"><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </section>

          <section className="wrap final">
            <PennEmblem size={56} />
            <p className="motto">In Gold We Trust</p>
            <a className="btn-gold" href="play/">Become a Citizen</a>
          </section>
        </main>
      )}

      <footer className="wrap footer">
        <span>© Tiny Mana Studios · JotOS, Jottonia and all names are provisional working titles.</span>
        <span>A game with fictional currency only. No real-money trading, wagering or cash-out.</span>
        <span>In honour of Jahn Otto Andersen, creator of the original Jottonia.</span>
      </footer>

      {lightbox !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={GALLERY[lightbox].caption} onClick={() => setLightbox(null)}
          onKeyDown={(e) => e.key === 'Escape' && setLightbox(null)}>
          <img src={GALLERY[lightbox].src} alt={GALLERY[lightbox].alt} />
          <button autoFocus onClick={() => setLightbox(null)}>Close</button>
        </div>
      )}
    </>
  );
}
