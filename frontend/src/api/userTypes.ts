import type { GlobalRole } from '../auth';

export type PlayerPosition = 'goalkeeper' | 'defender' | 'midfielder' | 'forward';
export type PreferredFoot = 'left' | 'right' | 'both';
export type PlayerGender = 'male' | 'female';
export type FriendshipStatus = 'pending' | 'accepted' | 'rejected' | 'blocked';

export type Paginated<T> = { items: T[]; total: number; page: number; limit: number };

// Wire types for the user-service DTOs. Dates arrive as strings in JSON.
// The profile picture is not a field: it is uploaded with PUT /api/users/me/avatar.
export type CreateUser = {
  firstName: string;
  lastName: string;
  username: string;
  dateOfBirth: string;
  nationality: string;
  bio?: string;
};
// null clears the bio.
export type UpdateUser = Partial<Omit<CreateUser, 'bio'>> & { bio?: string | null };

export type PublicUser = Pick<CreateUser, 'firstName' | 'lastName' | 'username' | 'nationality'> & {
  id: string;
  // always set: the default picture when the user has not uploaded one
  avatarUrl: string;
  bio?: string | null;
};
export type UserProfile = PublicUser & {
  email: string;
  dateOfBirth: string;
  roles: GlobalRole[];
  isVerified: boolean;
  createdAt: string;
};

export type CreatePlayerProfile = {
  position: PlayerPosition;
  preferredFoot: PreferredFoot;
  height: number;
  weight: number;
  jerseyNumber: number;
  // men's tournaments take male players, women's female ones. Chosen once: after that only an admin changes it.
  gender: PlayerGender;
};
export type UpdatePlayerProfile = Partial<CreatePlayerProfile>;
// gender is null on a profile made before it existed (December 2026): it can then join mixed tournaments only
export type PublicPlayer = Omit<CreatePlayerProfile, 'weight' | 'gender'> & { userId: string; gender: PlayerGender | null };
export type PlayerProfile = PublicPlayer & { id: string; weight: number; createdAt: string; updatedAt: string };

export type FriendRequest = {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  createdAt: string;
  respondedAt?: string | null;
  cooldownUntil?: string | null;
  requester?: PublicUser;
  addressee?: PublicUser;
};
// online: seen by user-service in the last 90 s (the app sends a heartbeat every 30 s)
export type Friend = { friend: PublicUser; since: string | null; online: boolean };
export type BlockedUser = { blockedUser: PublicUser; blockedAt: string | null };

// GET /friends/relationship/:userId: which buttons a profile shows
export type Relationship =
  | { status: 'none'; cooldownUntil?: string; requestId?: string }
  | { status: 'pending_outgoing' | 'pending_incoming'; requestId: string }
  | { status: 'friends' | 'blocked_by_me' };
