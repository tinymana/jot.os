import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type Permission = 'ledger:read' | 'ledger:write' | 'market:read' | 'market:trade' | 'news:read' | 'store:buy' | 'profile:write' | 'leaderboard:read';

export interface AppProps { sub: string[] }

export interface AppDef {
  /** Stable id; also the route segment (#/app/<id>). Never rename. */
  id: string;
  name: string;
  icon: string;
  /** Tile background. */
  tile: string;
  tileInk?: string;
  /** Status-bar ink while this app is foreground. */
  statusInk?: string;
  /** Opaque status-bar strip so content never scrolls under the clock. */
  statusBg?: string;
  permissions: Permission[];
  availability: 'mvp' | 'later';
  dock?: boolean;
  component?: LazyExoticComponent<ComponentType<AppProps>>;
  teaser?: string;
}

/**
 * The JotOS app registry. All apps share one authoritative economy/ledger via the game store;
 * no app keeps its own balance. "later" apps are registered as locked teasers only.
 */
export const APPS: AppDef[] = [
  { id: 'robinu', statusBg: '#000000', name: 'Robin U', icon: 'chart', tile: 'linear-gradient(145deg,#1ed36f,#0a7a3c)', permissions: ['market:read', 'market:trade', 'ledger:read'], availability: 'mvp', dock: true, component: lazy(() => import('../apps/RobinU')) },
  { id: 'bank', statusBg: '#0e1836', name: 'Bank of Jottonia', icon: 'bank', tile: 'linear-gradient(145deg,#26386c,#0d1838)', tileInk: '#ecc976', permissions: ['ledger:read'], availability: 'mvp', dock: true, component: lazy(() => import('../apps/Bank')) },
  { id: 'times', statusBg: '#f6f1e4', name: 'Jottonia Times', icon: 'news', tile: 'linear-gradient(145deg,#f6f0e1,#d9cfb6)', tileInk: '#1d1a14', statusInk: '#1d1a14', permissions: ['news:read', 'market:read'], availability: 'mvp', dock: true, component: lazy(() => import('../apps/Times')) },
  { id: 'jotazon', statusBg: '#121016', name: 'Jotazon', icon: 'bag', tile: 'linear-gradient(145deg,#ffb347,#e2731c)', tileInk: '#2a1300', permissions: ['store:buy', 'ledger:read'], availability: 'mvp', dock: true, component: lazy(() => import('../apps/Jotazon')) },
  { id: 'richlist', statusBg: '#2a1f08', name: 'Rich List', icon: 'trophy', tile: 'linear-gradient(145deg,#f6e0a0,#b98d34)', tileInk: '#2b1d03', permissions: ['leaderboard:read'], availability: 'mvp', component: lazy(() => import('../apps/RichList')) },
  { id: 'settings', statusBg: '#0d0f16', name: 'Citizen ID', icon: 'id', tile: 'linear-gradient(145deg,#8e96a8,#4b5266)', permissions: ['profile:write'], availability: 'mvp', component: lazy(() => import('../apps/Settings')) },
  // ---- later (locked; not implemented before MVP approval)
  { id: 'jothebys', name: "Jotheby's", icon: 'crown', tile: 'linear-gradient(145deg,#5b1f2a,#2b0d14)', permissions: [], availability: 'later', teaser: 'Auctions of rare collectibles, with escrow and anti-collusion safeguards.' },
  { id: 'motors', statusBg: '#140a0a', name: 'Jot Motors', icon: 'car', tile: 'linear-gradient(145deg,#c0392b,#5e130c)', permissions: ['store:buy'], availability: 'mvp', component: lazy(() => import('../apps/Motors')) },
  { id: 'jotbnb', statusBg: '#160b10', name: 'Jotbnb', icon: 'home', tile: 'linear-gradient(145deg,#ff6f91,#b3314f)', permissions: ['store:buy'], availability: 'mvp', component: lazy(() => import('../apps/Jotbnb')) },
  { id: 'marina', statusBg: '#06121a', name: 'Marina', icon: 'ship', tile: 'linear-gradient(145deg,#4fc3e0,#145a7a)', permissions: ['store:buy'], availability: 'mvp', component: lazy(() => import('../apps/Marina')) },
  { id: 'jotter', statusBg: '#07101f', name: 'Jotter', icon: 'people', tile: 'linear-gradient(145deg,#5b8cff,#2a4bb0)', permissions: ['market:read'], availability: 'mvp', component: lazy(() => import('../apps/Jotter')) },
  { id: 'messages', name: 'Messages', icon: 'bell', tile: 'linear-gradient(145deg,#33c98f,#117a52)', permissions: [], availability: 'later', teaser: 'Friend invitations and private chat with block/report tools.' },
];

export const APP_BY_ID: Record<string, AppDef> = Object.fromEntries(APPS.map((a) => [a.id, a]));
