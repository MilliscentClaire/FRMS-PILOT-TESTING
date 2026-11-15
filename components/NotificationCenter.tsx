/**
 * NotificationCenter Component
 *
 * Displays a bell icon with badge count that opens a popover showing notification history.
 * Notifications include approval, rejection, pending, and payment updates for facility requests.
 *
 * Features:
 * - Badge showing unread notification count
 * - Color-coded notifications by type
 * - Mark as read on click
 * - Mark all as read and clear all actions
 * - Relative timestamps (e.g., "2h ago", "3d ago")
 * - Persistent storage via localStorage
 *
 * Usage:
 * Import and use in Layout or any top-level component:
 * <NotificationCenter
 * notifications={notifications}
 * onMarkAsRead={handleMarkAsRead}
 * onMarkAllAsRead={handleMarkAllAsRead}
 * onClearAll={handleClearAll}
 * />
 *
 * To create new notifications, use the helper functions from NotificationHelpers.tsx
 */

import { useState } from "react";
import { Bell, Check, X, Clock, DollarSign, Ban } from "lucide-react";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Badge } from "./ui/badge";
import { ScrollArea } from "./ui/scroll-area";
import { Separator } from "./ui/separator";

export interface Notification {
  id: string;
  type: "approval" | "rejection" | "pending" | "submission" | "payment" | "payment_required" | "expired" | "cancelled";
  title: string;
  message: string;
  requestId: string;
  requestName: string;
  timestamp: Date;
  read: boolean;
}

interface NotificationCenterProps {
  notifications: Notification[];
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

export function NotificationCenter({
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getNotificationIcon = (type: Notification["type"]) => {
    switch (type) {
      case "approval":
        return <Check className="w-5 h-5 text-green-600" />;
      case "rejection":
        return <X className="w-5 h-5 text-red-600" />;
      case "payment":
        return <DollarSign className="w-5 h-5 text-blue-600" />;
      case "cancelled":
        return <Ban className="w-5 h-5 text-slate-600" />;
      case "expired":
        return <Clock className="w-5 h-5 text-zinc-600" />;
      default:
        return <Clock className="w-5 h-5 text-yellow-600" />;
    }
  };

  const getNotificationBgColor = (
    type: Notification["type"],
    read: boolean,
  ) => {
    if (read) return "bg-gray-50";
    switch (type) {
      case "approval":
        return "bg-green-50 border-green-100";
      case "rejection":
        return "bg-red-50 border-red-100";
      case "payment":
        return "bg-blue-50 border-blue-100";
      case "cancelled":
        return "bg-slate-100 border-slate-200";
      case "expired":
        return "bg-zinc-100 border-zinc-200";
      default:
        return "bg-yellow-50 border-yellow-100";
    }
  };

  const formatTimestamp = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative hover:bg-gray-100"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 bg-[#C41E3A] text-white text-xs">
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h3 className="font-semibold">Notifications</h3>
            <p className="text-sm text-gray-600">
              {unreadCount > 0 ? `${unreadCount} unread` : "All caught up!"}
            </p>
          </div>
          {notifications.length > 0 && (
            <div className="flex gap-2">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onMarkAllAsRead}
                  className="text-xs"
                >
                  Mark all read
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearAll}
                className="text-xs text-red-600 hover:text-red-700"
              >
                Clear all
              </Button>
            </div>
          )}
        </div>

        <ScrollArea className="h-[400px]">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Bell className="w-12 h-12 text-gray-300 mb-3" />
              <p className="text-gray-500">No notifications yet</p>
              <p className="text-sm text-gray-400 mt-1">
                You'll be notified about request updates here
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  role="button"
                  tabIndex={0}
                  className={`p-4 transition-colors cursor-pointer hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#C41E3A] focus:ring-inset ${getNotificationBgColor(
                    notification.type,
                    notification.read,
                  )} ${!notification.read ? "border-l-4" : ""}`}
                  onClick={() => {
                    if (!notification.read) {
                      onMarkAsRead(notification.id);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (!notification.read) {
                        onMarkAsRead(notification.id);
                      }
                    }
                  }}
                  aria-label={`${notification.read ? "Read" : "Unread"} notification: ${notification.title}`}
                >
                  <div className="flex gap-3">
                    <div className="flex-shrink-0 mt-1">
                      {getNotificationIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <p
                          className={`text-sm ${!notification.read ? "font-semibold" : "font-medium"}`}
                        >
                          {notification.title}
                        </p>
                        {!notification.read && (
                          <div className="w-2 h-2 rounded-full bg-[#C41E3A] flex-shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-sm text-gray-600 mb-2">
                        {notification.message}
                      </p>
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-gray-500">
                          Request: {notification.requestName}
                        </p>
                        <p className="text-xs text-gray-400">
                          {formatTimestamp(notification.timestamp)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
