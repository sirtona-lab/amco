import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { io, type Socket } from "socket.io-client";
import { API_BASE, API_ROOT } from "../lib/config";
import { authFetch } from "../lib/http";
import { useAuth } from "./AuthContext";

export type NotificationRecord = {
  id: string;
  type: string;
  title?: string | null;
  message: string;
  prId?: string | null;
  createdAt: string;
  readAt?: string | null;
  meta?: unknown;
};

type NotificationCtx = {
  notifications: NotificationRecord[];
  unreadCount: number;
  loading: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationCtx | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const disconnectSocket = () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  };

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    try {
      const res = await authFetch(`${API_BASE}/notifications`);
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as NotificationRecord[];
      setNotifications(data);
    } catch (err) {
      console.error("Failed to load notifications", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const playChime = useCallback(() => {
    if (typeof window === "undefined") return;
    const AudioCtor: typeof AudioContext | undefined =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => undefined);
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 880;
    gain.gain.value = 0.001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.00001, now + 0.8);
    osc.start(now);
    osc.stop(now + 0.8);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close?.();
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!user || typeof window === "undefined") {
      disconnectSocket();
      return;
    }
    const baseUrl = API_ROOT.replace(/\/$/, "");
    const socket = io(`${baseUrl}/notifications`, {
      transports: ["websocket"],
      withCredentials: true,
      query: {
        userId: user.id,
        role: user.role,
        site: user.site ?? "",
      },
    });
    socketRef.current = socket;
    socket.on("notification", (payload: NotificationRecord) => {
      let shouldChime = false;
      setNotifications((prev) => {
        const exists = prev.some((item) => item.id === payload.id);
        const filtered = prev.filter((item) => item.id !== payload.id);
        if (!exists) shouldChime = true;
        return [payload, ...filtered].slice(0, 100);
      });
      if (shouldChime) {
        playChime();
      }
    });
    socket.on("disconnect", () => {
      // no-op; we reconnect on dependency change
    });
    return () => {
      socket.off("notification");
      socket.disconnect();
    };
  }, [user, playChime]);

  const markAsRead = useCallback(
    async (id: string) => {
      await authFetch(`${API_BASE}/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, readAt: new Date().toISOString() } : item)),
      );
    },
    [],
  );

  const markAllAsRead = useCallback(async () => {
    await authFetch(`${API_BASE}/notifications/read-all`, { method: "PATCH" });
    setNotifications((prev) => prev.map((item) => ({ ...item, readAt: new Date().toISOString() })));
  }, []);

  const value = useMemo<NotificationCtx>(
    () => ({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      loading,
      markAsRead,
      markAllAsRead,
    }),
    [notifications, loading, markAsRead, markAllAsRead],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
