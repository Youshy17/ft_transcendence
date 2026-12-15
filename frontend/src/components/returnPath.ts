// Where to go back to after logging in, registering or completing the profile.
export type SignInState = { from?: string };

// Only same-site paths are followed.
export function returnPath(state: unknown): string | undefined {
  const from = (state as SignInState | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : undefined;
}

export const CREATE_TOURNAMENT_PATH = '/account/tournaments/new';
