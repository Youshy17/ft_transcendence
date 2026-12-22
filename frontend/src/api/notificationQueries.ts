import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { useSession } from '../session/sessionContext';
import type { Notification, NotificationPage } from './notificationTypes';
import { dataOf, queryString, useAccountId } from './queryHelpers';

const BASE = '/api/notifications';
const PAGE_SIZE = 20;

export const notificationKey = (accountId: string | null) => ['private', accountId ?? 'none', 'notifications'] as const;
const unreadKey = (accountId: string | null) => [...notificationKey(accountId), 'unread'] as const;
const listKey = (accountId: string | null, unreadOnly: boolean) => [...notificationKey(accountId), 'list', unreadOnly] as const;

type Pages = InfiniteData<NotificationPage, string | undefined>;

// ---------- cache updates, shared by the buttons and the live events ----------

function eachList(queryClient: QueryClient, accountId: string | null, change: (items: Notification[]) => Notification[]) {
  queryClient.setQueriesData<Pages>({ queryKey: [...notificationKey(accountId), 'list'] }, (pages) => pages && {
    ...pages,
    pages: pages.pages.map((page) => ({ ...page, items: change(page.items) })),
  });
}

export function setUnread(queryClient: QueryClient, accountId: string | null, unreadCount: number) {
  queryClient.setQueryData(unreadKey(accountId), unreadCount);
}

export function addNotification(queryClient: QueryClient, accountId: string | null, notification: Notification, unreadCount: number) {
  setUnread(queryClient, accountId, unreadCount);
  queryClient.setQueriesData<Pages>({ queryKey: [...notificationKey(accountId), 'list'] }, (pages) => {
    if (!pages?.pages.length || pages.pages.some((page) => page.items.some((item) => item.id === notification.id))) return pages;
    const [first, ...rest] = pages.pages;
    return { ...pages, pages: [{ ...first, items: [notification, ...first.items] }, ...rest] };
  });
}

export function markReadInCache(queryClient: QueryClient, accountId: string | null, ids: readonly string[] | 'all', unreadCount: number) {
  setUnread(queryClient, accountId, unreadCount);
  const now = new Date().toISOString();
  eachList(queryClient, accountId, (items) => items.map((item) => (
    !item.read && (ids === 'all' || ids.includes(item.id)) ? { ...item, read: true, readAt: now } : item
  )));
}

export function removeFromCache(queryClient: QueryClient, accountId: string | null, id: string, unreadCount: number) {
  setUnread(queryClient, accountId, unreadCount);
  eachList(queryClient, accountId, (items) => items.filter((item) => item.id !== id));
}

// ---------- reads ----------

// The bell's number. The live connection keeps it current; the interval only covers a dropped connection.
export function useUnreadCount() {
  const { request } = useSession();
  const accountId = useAccountId();
  return useQuery({
    queryKey: unreadKey(accountId),
    enabled: accountId !== null,
    refetchInterval: 120_000,
    queryFn: async ({ signal }) => dataOf(await request<{ unreadCount: number }>(`${BASE}/unread-count`, { signal })).unreadCount,
  });
}

// Newest first, 20 at a time.
export function useNotifications(unreadOnly = false) {
  const { request } = useSession();
  const accountId = useAccountId();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: listKey(accountId, unreadOnly),
    enabled: accountId !== null,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: NotificationPage) => last.nextCursor ?? undefined,
    queryFn: async ({ pageParam, signal }) => {
      const page = dataOf(await request<NotificationPage>(
        `${BASE}/${queryString({ limit: PAGE_SIZE, before: pageParam, unread: unreadOnly || undefined })}`,
        { signal },
      ));
      setUnread(queryClient, accountId, page.unreadCount);
      return page;
    },
  });
}

// ---------- actions ----------

export type NotificationAction = { kind: 'read'; id: string } | { kind: 'read-all' } | { kind: 'delete'; id: string };

export function useNotificationAction() {
  const { request } = useSession();
  const accountId = useAccountId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: NotificationAction) => {
      switch (action.kind) {
        case 'read': {
          const { unreadCount } = dataOf(await request<{ unreadCount: number }>(`${BASE}/${action.id}/read`, { method: 'PATCH' }));
          markReadInCache(queryClient, accountId, [action.id], unreadCount);
          return;
        }
        case 'read-all':
          await request(`${BASE}/read-all`, { method: 'POST' });
          markReadInCache(queryClient, accountId, 'all', 0);
          return;
        case 'delete': {
          await request(`${BASE}/${action.id}`, { method: 'DELETE' });
          const unreadCount = dataOf(await request<{ unreadCount: number }>(`${BASE}/unread-count`)).unreadCount;
          removeFromCache(queryClient, accountId, action.id, unreadCount);
          return;
        }
      }
    },
  });
}
