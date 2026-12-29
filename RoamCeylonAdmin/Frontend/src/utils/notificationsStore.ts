import { useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';

export type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
};

type Listener = () => void;
let listeners: Listener[] = [];
let cachedNotifications: Notification[] = [];
let cachedUnreadCount: number = 0;
let cachedError: string | null = null;
let isFetching = false;
let sharedPollInterval: ReturnType<typeof setInterval> | null = null;

const getApiUrl = () => process.env.EXPO_PUBLIC_API_URL || 'http://192.168.8.198:3001';

const getAuthHeaders = async () => {
  const token = await SecureStore.getItemAsync('authToken');
  if (!token) return null;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
};

const startSharedPolling = () => {
  if (sharedPollInterval) return;
  sharedPollInterval = setInterval(() => {
    notificationsStore.fetchData();
  }, 15000);
};

const stopSharedPolling = () => {
  if (sharedPollInterval) {
    clearInterval(sharedPollInterval);
    sharedPollInterval = null;
  }
};

const filterNotificationsByModule = (
  allNotifications: Notification[],
  module?: string,
): Notification[] => {
  if (module === 'activity') {
    return allNotifications.filter(n =>
      n.type?.toLowerCase().includes('activity') ||
      n.title?.toLowerCase().includes('activity')
    );
  }
  if (module === 'shopping') {
    return allNotifications.filter(n =>
      n.type?.toLowerCase().includes('shop') ||
      n.title?.toLowerCase().includes('shop')
    );
  }
  if (module === 'guide') {
    return allNotifications.filter(n =>
      n.type?.toLowerCase().includes('booking') ||
      n.title?.toLowerCase().includes('booking')
    );
  }
  if (module === 'booking') {
    return allNotifications.filter(n =>
      n.type?.toLowerCase().includes('hotel') ||
      n.title?.toLowerCase().includes('hotel') ||
      n.type?.toLowerCase().includes('room') ||
      n.title?.toLowerCase().includes('room')
    );
  }
  return allNotifications;
};

export const notificationsStore = {
  getNotifications: () => cachedNotifications,
  getUnreadCount: () => cachedUnreadCount,
  getError: () => cachedError,
  
  fetchData: async () => {
    if (isFetching) return;
    isFetching = true;
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      cachedError = null;
      const res = await fetch(`${getApiUrl()}/notifications`, { headers });
      if (res.ok) {
        const data = await res.json();
        cachedNotifications = Array.isArray(data) ? data : (data.data || []);
        cachedUnreadCount = cachedNotifications.filter(n => !n.isRead).length;
        notificationsStore.notify();
      } else {
        cachedError = `HTTP Error: ${res.status}`;
        notificationsStore.notify();
      }
    } catch (error: any) {
      cachedError = error.message || 'Fetch failed';
      console.error('Failed to fetch notifications:', error);
      notificationsStore.notify();
    } finally {
      isFetching = false;
    }
  },

  markAllRead: async () => {
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      await fetch(`${getApiUrl()}/notifications/read-all`, {
        method: 'PATCH',
        headers,
      });
      cachedNotifications = cachedNotifications.map(n => ({ ...n, isRead: true }));
      cachedUnreadCount = 0;
      notificationsStore.notify();
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  },
  
  markRead: async (id: string) => {
    const target = cachedNotifications.find(n => n.id === id);
    if (!target || target.isRead) return;

    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      // Optimistic update
      cachedNotifications = cachedNotifications.map(n => 
        n.id === id ? { ...n, isRead: true } : n
      );
      cachedUnreadCount = cachedNotifications.filter(n => !n.isRead).length;
      notificationsStore.notify();

      await fetch(`${getApiUrl()}/notifications/${id}/read`, {
        method: 'PATCH',
        headers,
      });
    } catch (error) {
      console.error('Failed to mark as read:', error);
      // Re-fetch on error
      notificationsStore.fetchData();
    }
  },

  reset: () => {
    stopSharedPolling();
    cachedNotifications = [];
    cachedUnreadCount = 0;
    cachedError = null;
    notificationsStore.notify();
  },

  subscribe: (listener: Listener) => {
    listeners.push(listener);
    startSharedPolling();
    return () => {
      listeners = listeners.filter(l => l !== listener);
      if (listeners.length === 0) {
        stopSharedPolling();
      }
    };
  },

  notify: () => {
    listeners.forEach(listener => listener());
  }
};

export const useNotifications = (module?: string) => {
  const computeFiltered = () => {
    const filtered = filterNotificationsByModule(
      notificationsStore.getNotifications(),
      module,
    );
    return {
      notifications: filtered,
      unreadCount: filtered.filter(n => !n.isRead).length,
      error: notificationsStore.getError(),
    };
  };

  const [state, setState] = useState(computeFiltered);

  useEffect(() => {
    // Sync immediately for the requested module (avoids flashing unfiltered items)
    setState(computeFiltered());

    // Initial fetch if empty
    if (notificationsStore.getNotifications().length === 0 && !notificationsStore.getError()) {
      notificationsStore.fetchData();
    }

    const unsubscribe = notificationsStore.subscribe(() => {
      setState(computeFiltered());
    });

    return () => {
      unsubscribe();
    };
  }, [module]);

  return {
    ...state,
    markAllRead: notificationsStore.markAllRead,
    markRead: notificationsStore.markRead,
    refresh: notificationsStore.fetchData,
  };
};
