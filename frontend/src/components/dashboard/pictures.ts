import { useEffect, useState } from 'react';
import { PICTURE_TYPES } from '../../api/competitionQueries';
import { apiErrorText, apiStatus } from '../../api/errors';

export const megabytes = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

// Checked before sending, so the person gets a clear message without a round trip.
export function pictureProblem(file: File, maxBytes: number): string | null {
  if (!PICTURE_TYPES.includes(file.type)) return 'Choose a PNG, JPEG or WebP picture.';
  if (file.size > maxBytes) return `The picture can be at most ${megabytes(maxBytes)}.`;
  return null;
}

// The service's "too large" message counts bytes: say it in megabytes.
export function pictureErrorText(error: unknown, maxBytes: number, fallback: string): string {
  return apiStatus(error) === 413 ? `The picture can be at most ${megabytes(maxBytes)}.` : apiErrorText(error, fallback);
}

// A picture chosen in a form that creates something (a team, a tournament): shown from this device until it is sent.
export type ChosenPicture = { file: File; url: string };

export function useChosenPicture() {
  const [chosen, setChosen] = useState<ChosenPicture | null>(null);
  // the preview address holds the file in memory: let it go when another file is chosen or the form closes
  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen.url); }, [chosen]);
  const choose = (file: File | null) => setChosen(file ? { file, url: URL.createObjectURL(file) } : null);
  return [chosen, choose] as const;
}
