import { useState, useRef, useEffect, FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { MessageCircle, X, Send, Sparkles, Loader2 } from 'lucide-react';
import { aiApi } from '../../api/ai';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Hi! I'm the Repair assistant. Ask me about bookings, pricing, or how anything on the platform works." },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      aiApi.chat(
        message,
        messages.slice(-10).map((m) => ({ role: m.role, content: m.content }))
      ),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatMutation.isPending]);

  function handleSend(e: FormEvent) {
    e.preventDefault();
    const message = draft.trim();
    if (!message) return;

    setMessages((prev) => [...prev, { role: 'user', content: message }]);
    setDraft('');

    chatMutation.mutate(message, {
      onSuccess: (data) => setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]),
      onError: () =>
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: "Sorry, I couldn't process that. Please try again." },
        ]),
    });
  }

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 h-14 w-14 rounded-full bg-ink text-canvas shadow-ticket flex items-center justify-center hover:bg-ink-700 transition-colors z-40"
          aria-label="Open assistant"
        >
          <MessageCircle className="h-6 w-6" />
          <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-amber-500 border-2 border-canvas" />
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 w-80 sm:w-96 h-[520px] max-h-[70vh] bg-white rounded-2xl shadow-ticket border border-steel-100 flex flex-col z-40 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-ink text-canvas shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <span className="font-display font-semibold text-sm">Repair Assistant</span>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="p-1 hover:text-amber-500">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    m.role === 'user' ? 'bg-ink text-canvas rounded-br-sm' : 'bg-steel-50 text-ink rounded-bl-sm'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {chatMutation.isPending && (
              <div className="flex justify-start">
                <div className="bg-steel-50 rounded-2xl rounded-bl-sm px-3 py-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-steel-500" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-steel-100 p-2.5 shrink-0">
            <input
              className="input !py-2 text-sm"
              placeholder="Ask a question..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn-accent !px-3 !py-2" aria-label="Send" disabled={!draft.trim()}>
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
