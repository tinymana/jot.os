import type { Avatar as AvatarT } from '../engine/types';
import { Icon } from './Icons';

export const AVATAR_GLYPHS = ['crown', 'star', 'diamond', 'anchor', 'rocket', 'leaf', 'bolt', 'coin'];
export const AVATAR_COLORS = ['#d4af37', '#3b6ea8', '#c0392b', '#8e44ad', '#27ae60', '#d35400', '#16a2b8', '#5d6d7e'];

export function Avatar({ avatar, size = 40, label }: { avatar: AvatarT; size?: number; label?: string }) {
  return (
    <span role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      style={{
        width: size, height: size, borderRadius: '50%', display: 'inline-grid', placeItems: 'center', flex: 'none',
        background: `radial-gradient(circle at 30% 25%, ${avatar.color}ee, ${avatar.color}88 60%, #0008)`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 2px 6px rgba(0,0,0,0.3)', color: '#fff',
      }}>
      <Icon name={avatar.glyph} size={size * 0.52} weight={2} />
    </span>
  );
}
