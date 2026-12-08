import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Info,
  RefreshCw,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/transfersSettingsService';
import type { NotificationItem, NotificationSeverity } from '../../types/transfersSettings';

const SEVERITY_STYLES: Record<
  NotificationSeverity,
  { border: string; badge: string; icon: React.ReactNode }
> = {
  critical: {
    border: 'border-rose-200 bg-rose-50/40',
    badge: 'bg-rose-100 text-rose-800',
    icon: <AlertCircle className="h-5 w-5 text-rose-600" />,
  },
  warning: {
    border: 'border-amber-200 bg-amber-50/40',
    badge: 'bg-amber-100 text-amber-800',
    icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
  },
  info: {
    border: 'border-sky-200 bg-sky-50/30',
    badge: 'bg-sky-100 text-sky-800',
    icon: <Info className="h-5 w-5 text-sky-600" />,
  },
};

export const NotificationsPage: React.FC = () => {
  const { token, setUnreadAlertsCount } = useFacilitySession();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchNotifications(token, filter);
    if (!res.ok || !res.data) {
      setError(res.message || 'Unable to load notifications.');
      setIsLoading(false);
      return;
    }

    setItems(res.data.items || []);
    setUnreadCount(res.data.unreadCount ?? 0);
    setUnreadAlertsCount(res.data.unreadCount ?? 0);
    setIsLoading(false);
  }, [token, filter, setUnreadAlertsCount]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (item: NotificationItem) => {
    if (!token || item.isRead) return;
    setBusyId(item.id);
    const res = await markNotificationRead(token, item.id);
    setBusyId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    const nextUnread = res.data?.unreadCount ?? Math.max(0, unreadCount - 1);
    setUnreadCount(nextUnread);
    setUnreadAlertsCount(nextUnread);
    await loadNotifications();
  };

  const handleMarkAllRead = async () => {
    if (!token || unreadCount === 0) return;
    setMarkingAll(true);
    setError(null);

    const res = await markAllNotificationsRead(token);
    setMarkingAll(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setUnreadCount(0);
    setUnreadAlertsCount(0);
    await loadNotifications();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Stay updated on low stock, expiring medicines, transfer updates, and order reminders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={markingAll || unreadCount === 0}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4 text-teal-600" />
            Mark All Read ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => void loadNotifications()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === 'unread'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {error && (
        <div role="alert" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading notifications...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Bell className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">
            {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {filter === 'unread'
              ? 'You have zero unread alerts right now.'
              : 'Alerts for low stock, near-expiry batches, and transfers will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const style = SEVERITY_STYLES[item.severity] || SEVERITY_STYLES.info;
            return (
              <div
                key={item.id}
                className={`flex flex-col gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-center sm:justify-between ${
                  item.isRead ? 'border-slate-200 bg-white opacity-80' : style.border
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">{style.icon}</div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${style.badge}`}
                      >
                        {item.severity}
                      </span>
                      {!item.isRead && (
                        <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          Unread
                        </span>
                      )}
                      {item.isSystemLive && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Stock Alert
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{item.message}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {!item.isRead && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleMarkRead(item)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5 text-teal-600" />
                    Mark Read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
