import { SetMetadata } from '@nestjs/common';

export const OPTIONAL_AUTH_KEY = 'optionalAuth';

/** Guests may call this route: without a token, @CurrentUser() is undefined. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);
