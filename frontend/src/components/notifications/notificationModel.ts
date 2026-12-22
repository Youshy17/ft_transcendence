import { formatDate } from '../dashboard/dashboardModel';

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [['minute', 60], ['hour', 3_600], ['day', 86_400]];

// "just now", "5 minutes ago", "yesterday"; after a week, the date.
export function timeAgo(value: string, now = Date.now()): string {
  const seconds = (now - new Date(value).getTime()) / 1000;
  if (seconds < 45) return 'just now';
  if (seconds >= 7 * 86_400) return formatDate(value);
  const [unit, size] = [...STEPS].reverse().find(([, step]) => seconds >= step) ?? STEPS[0];
  return relative.format(-Math.max(1, Math.round(seconds / size)), unit);
}

export const unreadLabel = (count: number) => (count === 1 ? '1 unread notification' : `${count} unread notifications`);
export const badgeText = (count: number) => (count > 9 ? '9+' : String(count));
