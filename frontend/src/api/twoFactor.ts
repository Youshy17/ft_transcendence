import { apiErrorCode, apiErrorDetail, apiStatus, describeApiError } from './errors';

// auth-service sends at most one log-in code a minute; Settings waits as long.
export const RESEND_SECONDS = 60;

// What a refused code means: try again (code), start over (ended), or something else went wrong (form).
export type CodeProblem = { code: string } | { ended: string } | { form: string };

export function codeProblem(error: unknown): CodeProblem {
  const status = apiStatus(error);
  if (apiErrorCode(error) === 'invalid_code') {
    const left = Number(apiErrorDetail(error, 'attemptsLeft'));
    return { code: `This code is not right.${left > 0 ? ` ${left} ${left === 1 ? 'try' : 'tries'} left.` : ''}` };
  }
  if (status === 429) return { ended: 'Too many wrong codes.' };
  // 400: the challenge in the address is not one of ours
  if (status === 410 || status === 400) return { ended: 'This code has expired.' };
  return { form: describeApiError(error, 'The code could not be checked. Please try again.') };
}
