export type UserRole = 'admin' | 'player' | 'manager';
export type PlayerPosition = 'goalkeeper' | 'defender' | 'midfielder' | 'forward';
export type PreferredFoot = 'left' | 'right' | 'both';
export type FriendshipStatus = 'pending' | 'accepted' | 'rejected' | 'blocked';

export type PaginationQuery = { page?: number; limit?: number; search?: string };
export type Paginated<T> = { items: T[]; total: number; page: number; limit: number };

// Wire types for the user-service DTOs. Dates arrive as strings in JSON.
export type CreateUser = {
  firstName: string;
  lastName: string;
  username: string;
  dateOfBirth: string;
  nationality: string;
  avatar?: string;
  bio?: string;
};
export type UpdateUser = Partial<CreateUser>;
export type AdminUpdateUser = UpdateUser & { role?: UserRole[] };

export type PublicUser = Pick<CreateUser, 'firstName' | 'lastName' | 'username' | 'nationality'> & {
  id: string;
  avatar?: string | null;
  bio?: string | null;
};
export type UserProfile = PublicUser & {
  email: string;
  dateOfBirth: string;
  role: UserRole[];
  isVerified: boolean;
  createdAt: string;
};

export type CreatePlayerProfile = {
  position: PlayerPosition;
  preferredFoot: PreferredFoot;
  height: number;
  weight: number;
  jerseyNumber: number;
  teamIds?: string[];
};
export type UpdatePlayerProfile = Partial<CreatePlayerProfile>;

export type PlayerStats = {
  matchesPlayed: number;
  starts: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
};
export type UpdatePlayerStats = Partial<PlayerStats>;
export type PublicPlayer = Omit<CreatePlayerProfile, 'weight'> & { userId: string; stats?: PlayerStats };
export type PlayerProfile = PublicPlayer & { id: string; weight: number; createdAt: string; updatedAt: string };

export type SendFriendRequest = { addresseeId: string };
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
export type Friend = { friend: PublicUser; since: string | null };
export type BlockedUser = { blockedUser: PublicUser; blockedAt: string | null };
