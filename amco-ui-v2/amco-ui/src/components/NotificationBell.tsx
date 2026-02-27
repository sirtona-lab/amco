import { useEffect, useMemo, useRef, useState } from "react";
import { useNotifications } from "../context/NotificationContext";

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function NotificationBell() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!open) return;
      if (!popoverRef.current) return;
      if (popoverRef.current.contains(event.target as Node)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const topNotifications = useMemo(() => notifications.slice(0, 6), [notifications]);

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex items-center rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-600 shadow-sm transition hover:border-cyan-400 hover:text-cyan-700"
        aria-label="Notifications"
      >
        <BellIcon />
        {loading && (
          <span className="ml-2 text-xs font-medium text-slate-400" aria-live="polite">
            Loading…
          </span>
        )}
        {!loading && unreadCount > 0 && (
          <span className="ml-2 rounded-full bg-cyan-600 px-2 py-0.5 text-xs font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-3 w-80 max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Notifications</p>
              <p className="text-xs text-slate-500">
                {unreadCount === 0 ? "You're all caught up" : `${unreadCount} unread`}
              </p>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  void markAllAsRead();
                }}
                className="text-xs font-semibold text-cyan-600 hover:text-cyan-500"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {topNotifications.length === 0 && (
              <div className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                No notifications yet.
              </div>
            )}
            {topNotifications.map((notif) => {
              const timestamp = notif.createdAt ? timeFormatter.format(new Date(notif.createdAt)) : "";
              return (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    void markAsRead(notif.id);
                    setOpen(false);
                  }}
                  className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition ${
                    notif.readAt ? "border-slate-200 bg-white" : "border-cyan-200 bg-cyan-50"
                  }`}
                >
                  <p className="font-semibold text-slate-800">{notif.title ?? "Purchase Request"}</p>
                  <p className="text-xs text-slate-600">{notif.message}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-400">{timestamp}</p>
                </button>
              );
            })}
          </div>
          {notifications.length > topNotifications.length && (
            <p className="mt-3 text-center text-[11px] text-slate-400">
              Showing {topNotifications.length} of {notifications.length}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3a5 5 0 00-5 5v3.5L6 14h12l-1-2.5V8a5 5 0 00-5-5z" strokeLinecap="round" />
      <path d="M13.73 21a2 2 0 01-3.46 0" />
    </svg>
  );
}
