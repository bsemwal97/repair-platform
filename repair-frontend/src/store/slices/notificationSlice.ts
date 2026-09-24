import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { apiClient, ApiResponse } from '../../api/client';
import { Notification } from '../../types';

interface NotificationState {
  items: Notification[];
  unreadCount: number;
}

const initialState: NotificationState = { items: [], unreadCount: 0 };

export const fetchNotifications = createAsyncThunk('notifications/fetch', async () => {
  const { data } = await apiClient.get<ApiResponse<Notification[]>>('/notifications');
  return data.data;
});

export const fetchUnreadCount = createAsyncThunk('notifications/fetchUnreadCount', async () => {
  const { data } = await apiClient.get<ApiResponse<{ count: number }>>('/notifications/unread-count');
  return data.data.count;
});

export const markNotificationRead = createAsyncThunk('notifications/markRead', async (id: string) => {
  await apiClient.patch(`/notifications/${id}/read`);
  return id;
});

export const markAllNotificationsRead = createAsyncThunk('notifications/markAllRead', async () => {
  await apiClient.patch('/notifications/read-all');
});

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.items = action.payload;
      })
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload;
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const item = state.items.find((n) => n.id === action.payload);
        if (item) item.readAt = new Date().toISOString();
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        const now = new Date().toISOString();
        state.items.forEach((n) => {
          if (!n.readAt) n.readAt = now;
        });
        state.unreadCount = 0;
      });
  },
});

export default notificationSlice.reducer;
