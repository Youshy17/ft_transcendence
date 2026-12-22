// notification-service (services/notification-service/README.md)
export type Notification = {
  id: string;
  // the event's routing key, e.g. "competition.team_request_created"
  type: string;
  // ready-to-show English text
  title: string;
  // a route of this site, e.g. "/account/teams/<teamId>"
  link: string | null;
  // who did it; the name comes from user-service
  actorId: string | null;
  data: Record<string, unknown>;
  read: boolean;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPage = { items: Notification[]; unreadCount: number; nextCursor: string | null };
