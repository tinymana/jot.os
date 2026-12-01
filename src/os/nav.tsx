import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** Hash router for deep links: #/app/robinu/stock/PXVT */
interface NavCtx {
  path: string;
  segments: string[];
  go: (path: string) => void;
  back: () => void;
  /** Go to `path` without leaving the current screen in history (e.g. a finished form). */
  replace: (path: string) => void;
  home: () => void;
}
const Ctx = createContext<NavCtx | null>(null);

const read = () => {
  const h = window.location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
};

function parent(path: string): string {
  const seg = path.split('/').filter(Boolean);
  if (seg[0] !== 'app' || seg.length <= 2) return '/';
  return `/${seg.slice(0, Math.max(2, seg.length - 2)).join('/')}`;
}

/**
 * Back behaves like a phone:
 *  - came from another screen of the same app, or from another app (e.g. a Times story → a stock) → return there;
 *  - app was opened from the home screen straight onto an inner screen (apps resume where you left them) → step up
 *    to that screen's parent inside the app, so Back never drops you out of the app from a deep screen;
 *  - at an app's first screen → home.
 * We keep our own stack of visited paths, kept in sync with the browser/OS back gesture via hashchange.
 */
export function NavProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(read);
  const stack = useRef<string[]>([read()]);

  useEffect(() => {
    const onHash = () => {
      const cur = read(); const st = stack.current;
      if (st.length > 1 && st[st.length - 2] === cur) st.pop(); // browser / gesture back
      else if (st[st.length - 1] !== cur) st.push(cur);         // forward, typed URL, external link
      setPath(cur);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((p: string) => {
    if (p === read()) return;
    stack.current.push(p);
    window.location.hash = p;
  }, []);

  const back = useCallback(() => {
    const cur = read(); const st = stack.current;
    if (cur === '/') return;
    const prev = st.length > 1 ? st[st.length - 2] : null;
    const up = parent(cur);
    // Opened from home (or a cold deep link) straight onto an inner screen: step up inside the app.
    if (up !== '/' && (prev === null || prev === '/')) {
      st[st.length - 1] = up;
      window.history.replaceState(null, '', `#${up}`);
      setPath(up);
      return;
    }
    if (prev !== null) { st.pop(); window.history.back(); return; }
    st[st.length - 1] = up;
    window.history.replaceState(null, '', `#${up}`);
    setPath(up);
  }, []);

  const replace = useCallback((p: string) => {
    if (p === read()) return;
    stack.current[stack.current.length - 1] = p;
    window.history.replaceState(null, '', `#${p}`);
    setPath(p);
  }, []);

  const home = useCallback(() => {
    if (read() === '/') return;
    stack.current.push('/');
    window.location.hash = '/';
  }, []);

  const value = useMemo(() => ({ path, segments: path.split('/').filter(Boolean), go, back, replace, home }), [path, go, back, replace, home]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNav(): NavCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNav outside NavProvider');
  return c;
}
