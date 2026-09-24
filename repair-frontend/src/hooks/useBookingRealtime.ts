import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { ChatMessage } from '../types';

const SOCKET_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/api\/v1\/?$/, '');

/**
 * Joins a booking's chat room over Socket.IO and invalidates the React Query
 * cache on new messages, so the existing REST-backed message list re-fetches
 * instantly instead of waiting for its next poll. If the socket can't
 * connect (no server, network issue), the page keeps working exactly as
 * before via the 5s poll in MessagesPage — this is purely additive.
 */
export function useBookingRealtime(bookingId: string | null) {
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!bookingId) return;

    const token = localStorage.getItem('repair_access_token');
    if (!token) return;

    const socket = io(SOCKET_URL, { auth: { token }, reconnectionAttempts: 3 });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join-booking', bookingId);
    });

    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('new-message', (message: ChatMessage) => {
      queryClient.setQueryData<ChatMessage[]>(['chat', bookingId], (prev) =>
        prev && !prev.some((m) => m.id === message.id) ? [...prev, message] : prev
      );
    });

    socket.on('messages-read', () => {
      queryClient.invalidateQueries({ queryKey: ['chat', bookingId] });
    });

    return () => {
      socket.emit('leave-booking', bookingId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [bookingId, queryClient]);

  return { connected };
}
