import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { useSession } from '../session/sessionContext';
import { addNotification, markReadInCache, notificationKey, removeFromCache } from './notificationQueries';
import type { Notification } from './notificationTypes';

const PATH = '/ws/notifications/socket.io';
// after a refused token: renew it, then try again, a few times at most
const RETRY_MS = 2_000;
const MAX_RETRIES = 3;

// What a notification is about may have changed on other pages: read those again.
function refreshRelated(queryClient: QueryClient, accountId: string, type: string) {
  const keys: (readonly unknown[])[] = [];
  if (type.startsWith('user.friend_')) keys.push(['private', accountId, 'users', 'friends']);
  else if (type.startsWith('user.')) keys.push(['private', accountId, 'users']);
  if (type.startsWith('competition.')) keys.push(['private', accountId, 'competitions'], ['public', 'tournament'], ['public', 'tournaments']);
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
}

// One connection per logged-in tab: new notifications, and the ones read or deleted in another tab.
// The token goes in the handshake; the service closes the connection when it expires and socket.io comes back
// with the current one.
export function useLiveNotifications() {
  const { auth, request } = useSession();
  const queryClient = useQueryClient();
  const accountId = auth.status === 'authenticated' ? auth.identity.sub : null;
  const token = auth.status === 'authenticated' ? auth.accessToken : null;
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    if (!accountId) return;
    let retries = 0;
    let timer: number | undefined;
    const socket = io({
      path: PATH,
      transports: ['websocket', 'polling'],
      auth: (send) => send({ token: tokenRef.current }),
    });

    // pushes sent while the connection was down are not replayed
    socket.on('connect', () => {
      retries = 0;
      void queryClient.invalidateQueries({ queryKey: notificationKey(accountId) });
    });
    // A refused token does not reconnect by itself. Any request renews an expired token first.
    socket.on('connect_error', (error) => {
      if (error.message !== 'invalid_token' || retries >= MAX_RETRIES) return;
      retries += 1;
      timer = window.setTimeout(() => {
        void request('/api/notifications/unread-count').catch(() => undefined).finally(() => socket.connect());
      }, RETRY_MS);
    });
    socket.on('notification:new', ({ notification, unreadCount }: { notification: Notification; unreadCount: number }) => {
      addNotification(queryClient, accountId, notification, unreadCount);
      refreshRelated(queryClient, accountId, notification.type);
    });
    socket.on('notification:read', ({ ids, unreadCount }: { ids: string[] | 'all'; unreadCount: number }) => {
      markReadInCache(queryClient, accountId, ids, unreadCount);
    });
    socket.on('notification:deleted', ({ id, unreadCount }: { id: string; unreadCount: number }) => {
      removeFromCache(queryClient, accountId, id, unreadCount);
    });

    return () => {
      window.clearTimeout(timer);
      socket.disconnect();
    };
  }, [accountId, queryClient, request]);
}
