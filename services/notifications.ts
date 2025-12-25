import AsyncStorage from '@react-native-async-storage/async-storage';

// Notification storage key
const NOTIFICATIONS_STORAGE_KEY = '@notifications';

// Notification interface
export interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'ticket' | 'promo' | 'system' | 'event';
  read: boolean;
  data?: any; // For deep linking or additional data
  createdAt?: string; // ISO timestamp
}

export class NotificationService {
  private static instance: NotificationService;
  private listeners: Set<(notification: Notification) => void> = new Set();

  private constructor() {}

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  // Save notification to AsyncStorage
  async saveNotification(notification: Notification): Promise<void> {
    try {
      const notifications = await this.loadNotifications();
      
      // Add new notification at the beginning
      const updatedNotifications = [notification, ...notifications];
      
      // Limit to last 100 notifications to prevent storage bloat
      const limitedNotifications = updatedNotifications.slice(0, 100);
      
      await AsyncStorage.setItem(
        NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(limitedNotifications)
      );
      
      // Notify all listeners
      this.listeners.forEach((listener) => listener(notification));
      
      if (__DEV__) {
        console.log('[NotificationService] Saved notification:', notification.id);
      }
    } catch (error) {
      console.error('[NotificationService] Error saving notification:', error);
    }
  }

  // Load all notifications from AsyncStorage
  async loadNotifications(): Promise<Notification[]> {
    try {
      const data = await AsyncStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
      if (!data) {
        return [];
      }
      
      const notifications: Notification[] = JSON.parse(data);
      
      // Ensure all notifications have required fields
      return notifications.map((n) => ({
        ...n,
        read: n.read ?? false,
        type: n.type || 'system',
      }));
    } catch (error) {
      console.error('[NotificationService] Error loading notifications:', error);
      return [];
    }
  }

  // Mark notification as read
  async markAsRead(notificationId: string): Promise<void> {
    try {
      const notifications = await this.loadNotifications();
      const updatedNotifications = notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      );
      
      await AsyncStorage.setItem(
        NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(updatedNotifications)
      );
      
      if (__DEV__) {
        console.log('[NotificationService] Marked notification as read:', notificationId);
      }
    } catch (error) {
      console.error('[NotificationService] Error marking notification as read:', error);
    }
  }

  // Mark all notifications as read
  async markAllAsRead(): Promise<void> {
    try {
      const notifications = await this.loadNotifications();
      const updatedNotifications = notifications.map((n) => ({ ...n, read: true }));
      
      await AsyncStorage.setItem(
        NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(updatedNotifications)
      );
      
      if (__DEV__) {
        console.log('[NotificationService] Marked all notifications as read');
      }
    } catch (error) {
      console.error('[NotificationService] Error marking all notifications as read:', error);
    }
  }

  // Delete notification
  async deleteNotification(notificationId: string): Promise<void> {
    try {
      const notifications = await this.loadNotifications();
      const updatedNotifications = notifications.filter((n) => n.id !== notificationId);
      
      await AsyncStorage.setItem(
        NOTIFICATIONS_STORAGE_KEY,
        JSON.stringify(updatedNotifications)
      );
      
      if (__DEV__) {
        console.log('[NotificationService] Deleted notification:', notificationId);
      }
    } catch (error) {
      console.error('[NotificationService] Error deleting notification:', error);
    }
  }

  // Clear all notifications
  async clearAllNotifications(): Promise<void> {
    try {
      await AsyncStorage.removeItem(NOTIFICATIONS_STORAGE_KEY);
      
      if (__DEV__) {
        console.log('[NotificationService] Cleared all notifications');
      }
    } catch (error) {
      console.error('[NotificationService] Error clearing notifications:', error);
    }
  }

  // Get unread count
  async getUnreadCount(): Promise<number> {
    try {
      const notifications = await this.loadNotifications();
      return notifications.filter((n) => !n.read).length;
    } catch (error) {
      console.error('[NotificationService] Error getting unread count:', error);
      return 0;
    }
  }

  // Create a new notification (helper method)
  createNotification(
    title: string,
    message: string,
    type: Notification['type'] = 'system',
    data?: any
  ): Notification {
    return {
      id: `notification_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      title,
      message,
      time: this.formatTime(new Date()),
      type,
      read: false,
      data,
      createdAt: new Date().toISOString(),
    };
  }

  // Add and save notification (convenience method)
  async addNotification(
    title: string,
    message: string,
    type: Notification['type'] = 'system',
    data?: any
  ): Promise<void> {
    const notification = this.createNotification(title, message, type, data);
    await this.saveNotification(notification);
  }

  // Save notification to AsyncStorage (no push notifications)
  async showLocalNotification(
    title: string,
    message: string,
    type: Notification['type'] = 'system',
    data?: any
  ): Promise<void> {
    try {
      // Create and save notification to AsyncStorage only
      const notification = this.createNotification(title, message, type, data);
      await this.saveNotification(notification);

      if (__DEV__) {
        console.log('[NotificationService] Notification saved:', notification.id);
      }
    } catch (error) {
      console.error('[NotificationService] Error saving notification:', error);
    }
  }

  // Add listener for new notifications
  addListener(listener: (notification: Notification) => void): () => void {
    this.listeners.add(listener);
    
    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Format time for display
  private formatTime(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) {
      return 'Just now';
    } else if (diffMins < 60) {
      return `${diffMins} ${diffMins === 1 ? 'min' : 'mins'} ago`;
    } else if (diffHours < 24) {
      return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
    } else if (diffDays < 7) {
      return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });
    }
  }
}

// Export singleton instance
export const notificationService = NotificationService.getInstance();
