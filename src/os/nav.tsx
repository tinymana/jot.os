import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** Hash router for deep links: #/app/robinu/stock/PXVT */
interface NavCtx {
  path: string;
  segments: string[];
  go: (path: string) => void;
  back: () => void;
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

export function NavProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(read);
  const depth = useRef(0);

  useEffect(() => {
    const onHash = () => setPath(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((p: string) => {
    if (p === read()) return;
    depth.current += 1;
    window.location.hash = p;
  }, []);

  const back = useCallback(() => {
    const cur = read();
    if (cur === '/') return;
    if (depth.current > 0) { depth.current -= 1; window.history.back(); return; }
    window.history.replaceState(null, '', `#${parent(cur)}`);
    setPath(parent(cur));
  }, []);

  const home = useCallback(() => {
    if (read() === '/') return;
    depth.current += 1;
    window.location.hash = '/';
  }, []);

  const value = useMemo(() => ({ path, segments: path.split('/').filter(Boolean), go, back, home }), [path, go, back, home]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNav(): NavCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNav outside NavProvider');
  return c;
}
