'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send, Clock } from 'lucide-react';
import { DirectMessage, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface DirectChatPanelProps {
  currentUserId: string;
  peers: Profile[];
  selectedPeer: Profile | null;
  onSelectPeer: (p: Profile) => void;
}

export function DirectChatPanel({
  currentUserId,
  peers,
  selectedPeer,
  onSelectPeer,
}: DirectChatPanelProps) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedPeer) return;
    const supabase = getSupabase();

    async function load() {
      const { data } = await supabase
        .from('direct_messages')
        .select('*')
        .or(
          `and(sender_id.eq.${currentUserId},receiver_id.eq.${selectedPeer!.id}),and(sender_id.eq.${selectedPeer!.id},receiver_id.eq.${currentUserId})`
        )
        .order('created_at', { ascending: true })
        .limit(100);
      setMessages((data as DirectMessage[]) || []);
    }
    load();

    const ch = supabase
      .channel(`dm:${[currentUserId, selectedPeer.id].sort().join('_')}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const msg = payload.new as DirectMessage;
          const matchesPair =
            (msg.sender_id === currentUserId && msg.receiver_id === selectedPeer.id) ||
            (msg.sender_id === selectedPeer.id && msg.receiver_id === currentUserId);
          if (matchesPair) {
            setMessages((prev) =>
              prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [currentUserId, selectedPeer]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPeer || !text.trim() || sending) return;
    setSending(true);
    const supabase = getSupabase();
    const { error } = await supabase.from('direct_messages').insert({
      sender_id: currentUserId,
      receiver_id: selectedPeer.id,
      content: text.trim(),
    });
    if (!error) setText('');
    setSending(false);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 h-[440px]">
      <div className="bg-brand-panel border border-brand-border rounded-xl p-2.5 overflow-y-auto space-y-1">
        <div className="text-xs text-zinc-400 px-2 pb-1">Conversas</div>
        {peers.length === 0 ? (
          <p className="text-xs text-zinc-500 p-2">Adicione amigos para iniciar conversas.</p>
        ) : (
          peers.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelectPeer(p)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                selectedPeer?.id === p.id
                  ? 'bg-brand-accent text-white font-semibold'
                  : 'hover:bg-zinc-800 text-zinc-300'
              }`}
            >
              {p.username}
            </button>
          ))
        )}
      </div>

      <div className="md:col-span-2 bg-brand-panel border border-brand-border rounded-xl flex flex-col overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-brand-border flex items-center justify-between">
          <span className="font-semibold text-sm">
            {selectedPeer ? selectedPeer.username : 'Selecione uma conversa'}
          </span>
          <span className="text-[11px] text-zinc-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Histórico expira em 7 dias
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {!selectedPeer ? (
            <div className="text-xs text-zinc-500 text-center mt-10">
              Escolha um amigo à esquerda para trocar mensagens.
            </div>
          ) : messages.length === 0 ? (
            <div className="text-xs text-zinc-500 text-center mt-10">
              Nenhuma mensagem nos últimos 7 dias.
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === currentUserId;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] px-3 py-1.5 rounded-xl text-sm ${
                      mine
                        ? 'bg-brand-accent text-white'
                        : 'bg-zinc-800 text-zinc-100'
                    }`}
                  >
                    <p className="break-words">{m.content}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {selectedPeer && (
          <form onSubmit={handleSend} className="p-2.5 border-t border-brand-border flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder={`Mensagem para ${selectedPeer.username}...`}
              className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm focus:outline-none focus:border-brand-accent"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="px-3.5 py-2 rounded-lg bg-brand-accent hover:bg-violet-500 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
