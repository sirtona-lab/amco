import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { Notification } from '@prisma/client';

type IdentifiedSocket = Socket & {
  data: {
    userId?: string;
    role?: string;
    site?: string;
  };
};

const ALLOWED_ORIGINS = [
  'https://amco.sirtona.co',
  'http://37.60.234.31',
  'http://37.60.234.31:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
];

@WebSocketGateway({
  namespace: 'notifications',
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
})
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly userSockets = new Map<string, Set<IdentifiedSocket>>();
  private readonly roleSockets = new Map<string, Set<IdentifiedSocket>>();

  handleConnection(client: IdentifiedSocket) {
    const { userId, role, site } = this.extractIdentity(client);
    if (!userId && !role) {
      client.emit('notification:error', { message: 'Missing user id or role' });
      client.disconnect(true);
      return;
    }
    client.data.userId = userId;
    client.data.role = role ?? undefined;
    client.data.site = site ?? undefined;
    if (userId) this.attachToGroup(this.userSockets, userId, client);
    if (role) this.attachToGroup(this.roleSockets, role, client);
  }

  handleDisconnect(client: IdentifiedSocket) {
    if (client.data?.userId) {
      this.detachFromGroup(this.userSockets, client.data.userId, client);
    }
    if (client.data?.role) {
      this.detachFromGroup(this.roleSockets, client.data.role, client);
    }
  }

  emitNotification(notification: Notification) {
    const payload = this.serialize(notification);
    if (notification.recipientUserId) {
      this.emitToGroup(this.userSockets.get(notification.recipientUserId), payload);
    }
    if (notification.recipientRole) {
      this.emitToGroup(this.roleSockets.get(notification.recipientRole), payload);
    }
  }

  private extractIdentity(client: IdentifiedSocket) {
    const query = client.handshake.query;
    const auth = client.handshake.auth ?? {};
    const userId = this.pickString(query.userId ?? auth.userId);
    const role = this.pickString(query.role ?? auth.role);
    const site = this.pickString(query.site ?? auth.site);
    return { userId, role, site };
  }

  private pickString(value: unknown): string | undefined {
    if (Array.isArray(value)) return value[0] as string;
    if (typeof value === 'string') return value;
    if (value == null) return undefined;
    return String(value);
  }

  private attachToGroup(
    map: Map<string, Set<IdentifiedSocket>>,
    key: string,
    socket: IdentifiedSocket,
  ) {
    if (!map.has(key)) {
      map.set(key, new Set());
    }
    map.get(key)!.add(socket);
  }

  private detachFromGroup(
    map: Map<string, Set<IdentifiedSocket>>,
    key: string,
    socket: IdentifiedSocket,
  ) {
    const group = map.get(key);
    if (!group) return;
    group.delete(socket);
    if (group.size === 0) {
      map.delete(key);
    }
  }

  private emitToGroup(group: Set<IdentifiedSocket> | undefined, payload: unknown) {
    if (!group) return;
    group.forEach((socket) => socket.emit('notification', payload));
  }

  private serialize(notification: Notification) {
    return {
      ...notification,
      createdAt: notification.createdAt?.toISOString?.() ?? notification.createdAt,
      readAt: notification.readAt?.toISOString?.() ?? notification.readAt,
    };
  }
}
