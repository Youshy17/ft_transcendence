import { useState } from 'react';
import type { CSSProperties } from 'react';
import { isDefaultAvatar } from '../api/userQueries';
import type { PublicUser } from '../api/userTypes';
import { initialsFor } from './dashboard/dashboardModel';

// A person's round picture: the photo they uploaded, else their initials (on their team's color when given).
export function PlayerPicture({ user, name, color, size = 30 }: { user: PublicUser | undefined; name: string; color?: string; size?: number }) {
  const [failed, setFailed] = useState<string>();
  const url = user && !isDefaultAvatar(user.avatarUrl) ? user.avatarUrl : undefined;
  const style: CSSProperties = { width: size, height: size, fontSize: Math.round(size * 0.38), ...(color ? { background: color, color: '#fff' } : {}) };
  return (
    <span className="player-picture" style={style} aria-hidden="true">
      {url && url !== failed ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} /> : initialsFor(name)}
    </span>
  );
}
