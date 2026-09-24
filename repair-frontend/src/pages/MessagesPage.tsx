import { useState, FormEvent, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Send, MessageSquare, Paperclip, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { chatApi } from '../api/chat';
import { bookingApi } from '../api/booking';
import { uploadApi } from '../api/upload';
import { useAppSelector } from '../hooks/redux';
import { useBookingRealtime } from '../hooks/useBookingRealtime';
import { PageHeader } from '../components/layout/AppShell';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';

export default function MessagesPage() {
  const { user } = useAppSelector((s) => s.auth);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedBookingId = searchParams.get('booking');
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const isWorker = user?.role === 'WORKER' || user?.role === 'CONTRACTOR';
  const { data: bookings } = useQuery({
    queryKey: ['bookings', isWorker ? 'assigned' : 'mine'],
    queryFn: isWorker ? bookingApi.listAssignedToMe : bookingApi.listMine,
  });

  const conversations = bookings?.filter((b) => b.status !== 'PENDING') ?? [];

  const { data: messages, isLoading } = useQuery({
    queryKey: ['chat', selectedBookingId],
    queryFn: () => chatApi.listMessages(selectedBookingId!),
    enabled: !!selectedBookingId,
    // Real-time delivery (below) handles the common case instantly; this
    // poll is now just a fallback net in case a socket event was missed
    // (e.g. brief disconnect), so it no longer needs to be aggressive.
    refetchInterval: 20000,
  });

  const { connected: realtimeConnected } = useBookingRealtime(selectedBookingId);

  const sendMutation = useMutation({
    mutationFn: () => chatApi.sendMessage(selectedBookingId!, draft),
    onSuccess: () => {
      setDraft('');
      queryClient.invalidateQueries({ queryKey: ['chat', selectedBookingId] });
    },
  });

  const attachMutation = useMutation({
    mutationFn: async (file: File) => {
      const uploaded = await uploadApi.upload(file, 'CHAT_MEDIA');
      const type = file.type.startsWith('video') ? 'VIDEO' : file.type === 'application/pdf' ? 'PDF' : 'IMAGE';
      return chatApi.sendMessage(selectedBookingId!, uploaded.url, type);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chat', selectedBookingId] }),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleSend(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) sendMutation.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Messages"
        action={
          selectedBookingId && realtimeConnected ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-circuit-700">
              <span className="h-2 w-2 rounded-full bg-circuit-500 animate-pulse" /> Live
            </span>
          ) : undefined
        }
      />
      <div className="ticket p-0 overflow-hidden flex h-[calc(100vh-220px)] min-h-[420px]">
        <div
          className={`w-full sm:w-64 shrink-0 border-r border-steel-100 overflow-y-auto ${
            selectedBookingId ? 'hidden sm:block' : 'block'
          }`}
        >
          {conversations.length === 0 && (
            <p className="text-xs text-steel-500 p-4">Conversations appear once a booking is accepted.</p>
          )}
          {conversations.map((b) => (
            <button
              key={b.id}
              onClick={() => setSearchParams({ booking: b.id })}
              className={`w-full text-left px-4 py-3 border-b border-steel-50 hover:bg-steel-50 transition-colors ${
                selectedBookingId === b.id ? 'bg-steel-50' : ''
              }`}
            >
              <p className="font-semibold text-sm">{b.category}</p>
              <p className="text-xs text-steel-500 font-mono">#{b.id.slice(0, 8).toUpperCase()}</p>
            </button>
          ))}
        </div>

        <div className={`flex-1 flex-col min-w-0 ${selectedBookingId ? 'flex' : 'hidden sm:flex'}`}>
          {!selectedBookingId && (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState icon={MessageSquare} title="Select a conversation" body="Choose a booking on the left to view messages." />
            </div>
          )}

          {selectedBookingId && (
            <>
              <button
                className="sm:hidden flex items-center gap-1.5 text-xs text-steel-500 px-4 py-2.5 border-b border-steel-100 text-left"
                onClick={() => setSearchParams({})}
              >
                ← Back to conversations
              </button>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {isLoading && <Spinner />}
                {messages?.map((msg) => {
                  const isMine = msg.senderId === user?.id;
                  return (
                    <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                          isMine ? 'bg-ink text-canvas rounded-br-sm' : 'bg-steel-50 text-ink rounded-bl-sm'
                        }`}
                      >
                        {msg.type === 'IMAGE' ? (
                          <img src={msg.content} alt="Shared attachment" className="rounded-lg max-w-full max-h-64 object-cover" />
                        ) : msg.type === 'VIDEO' ? (
                          <video src={msg.content} controls className="rounded-lg max-w-full max-h-64" />
                        ) : msg.type === 'PDF' ? (
                          <a href={msg.content} target="_blank" rel="noopener noreferrer" className="underline text-sm">
                            View document
                          </a>
                        ) : (
                          <p>{msg.content}</p>
                        )}
                        <p className={`text-[10px] mt-1 ${isMine ? 'text-ink-300' : 'text-steel-500'}`}>
                          {format(new Date(msg.createdAt), 'h:mm a')}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-steel-100 p-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) attachMutation.mutate(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="p-2.5 text-steel-500 hover:text-ink shrink-0"
                  aria-label="Attach file"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={attachMutation.isPending}
                >
                  {attachMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </button>
                <input
                  className="input"
                  placeholder="Type a message"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button type="submit" className="btn-accent px-3" aria-label="Send" disabled={!draft.trim()}>
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
