import { useState } from 'react';
import type { ReactNode } from 'react';
import { avatarSrc, isDefaultAvatar, publicName } from '../../api/userQueries';
import type { PublicUser } from '../../api/userTypes';
import { Link } from 'react-router';
import { profilePath } from '../profilePath';
import { initialsFor } from './dashboardModel';

export function PersonAvatar({ user }: { user: PublicUser | null | undefined }) {
  const [failed, setFailed] = useState(false);
  // the default picture says nothing: initials tell people apart in a list
  const picture = isDefaultAvatar(user?.avatarUrl) ? undefined : avatarSrc(user?.avatarUrl);
  return (
    <span className="workspace-profile-avatar" aria-hidden="true">
      {picture && !failed ? <img src={picture} alt="" loading="lazy" onError={() => setFailed(true)} /> : initialsFor(publicName(user, '?'))}
    </span>
  );
}

// One person in a list: picture, name, @username and a line of details, with actions on the right.
export function PersonRow({ user, fallback = 'Unknown player', details, actions }: {
  user: PublicUser | null | undefined;
  fallback?: string;
  details?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li className="workspace-list-row workspace-list-row--wrap">
      <div className="workspace-person">
        <PersonAvatar user={user} />
        <div className="workspace-list-copy">
          <strong>{user ? <Link to={profilePath(user.id)}>{publicName(user)}</Link> : fallback}</strong>
          <span>{user ? `@${user.username}` : 'Profile unavailable'}{details ? <> · {details}</> : null}</span>
        </div>
      </div>
      {actions && <div className="workspace-row-actions">{actions}</div>}
    </li>
  );
}
