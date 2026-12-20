'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Send, Clock, MessageCircle, X, Eye } from 'lucide-react';
import { DirectMessage, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface DirectChatPanelProps {
  currentUserId: string;
  peers: Profile[];
  onlineUserIds: Set<string>;
  selectedPeer: Profile | null;
  unreadCounts: Record<string, number>;
  onSelectPeer: (p: Profile) => void;
  onClearUnread: (peerId: string) => void;
  onViewProfile: (p: Profile) => void;
  onClose: () => void;
}

export function DirectChatPanel({
  currentUserId,
  peers,
  onlineUserIds,
  selectedPeer,
  unreadCounts,
  onSelectPeer,
  onClearUnread,
  onViewProfile,
  onClose,
}: DirectChatPanelProps) {
  const [recentExtraPeers, setRecentExtraPeers] = useState<Profile[]>([]);
  const [lastMsgTime, setLastMsgTime] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Carrega todos os contatos com quem trocou DM nos ultimos 7 dias (mesmo se ainda nao for amigo)
  useEffect(() => {
    const supabase = getSupabase();
    async function loadRecentThreads() {
      const { data } = await supabase
        .from('direct_messages')
        .select('sender_id, receiver_id, created_at')
        .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
        .order('created_at', { ascending: false })
        .limit(120);

      if (!data) return;

      const latestByPeer: Record<string, string> = {};
      const missingIds = new Set<string>();
      const knownIds = new Set(peers.map((p) => p.id));

      for (const row of data as any[]) {
        const otherId = row.sender_id === currentUserId ? row.receiver_id : row.sender_id;
        if (!latestByPeer[otherId]) latestByPeer[otherId] = row.created_at;
        if (!knownIds.has(otherId)) missingIds.add(otherId);
      }

      setLastMsgTime(latestByPeer);

      if (missingIds.size > 0) {
        const { data: extraProfs } = await supabase
          .from('profiles')
          .select('*')
          .in('id', Array.from(missingIds));
        if (extraProfs) setRecentExtraPeers(extraProfs as Profile[]);
      }
    }
    loadRecentThreads();
  }, [currentUserId, peers]);

  // Une amigos + conversas recentes sem duplicar e ordena (nao lidas -> online -> mais recente)
  const allThreads = useMemo(() => {
    const map = new Map<string, Profile>();
    peers.forEach((p) => map.set(p.id, p));
    recentExtraPeers.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, p);
    });
    if (selectedPeer && !map.has(selectedPeer.id)) {
      map.set(selectedPeer.id, selectedPeer);
    }

    return Array.from(map.values()).sort((a, b) => {
      const unreadDiff = (unreadCounts[b.id] || 0) - (unreadCounts[a.id] || 0);
      if (unreadDiff !== 0) return unreadDiff;
      const onlineDiff = (onlineUserIds.has(b.id) ? 1 : 0) - (onlineUserIds.has(a.id) ? 1 : 0);
      if (onlineDiff !== 0) return onlineDiff;
      const tA = lastMsgTime[a.id] || '';
      const tB = lastMsgTime[b.id] || '';
      return tB.localeCompare(tA);
    });
  }, [peers, recentExtraPeers, selectedPeer, unreadCounts, onlineUserIds, lastMsgTime]);

  // Auto-seleciona primeira conversa se nenhuma estiver ativa
  useEffect(() => {
    if (!selectedPeer && allThreads.length > 0) {
      onSelectPeer(allThreads[0]);
    }
  }, [selectedPeer, allThreads, onSelectPeer]);

  // Carrega historico da conversa ativa + escuta novas mensagens em tempo real
  useEffect(() => {
    if (!selectedPeer) return;
    onClearUnread(selectedPeer.id);

    const supabase = getSupabase();
    async function loadMessages() {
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
    loadMessages();

    const ch = supabase
      .channel(`dm_active:${[currentUserId, selectedPeer.id].sort().join('_')}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const msg = payload.new as DirectMessage;
          const matchesPair =
            (msg.sender_id === currentUserId && msg.receiver_id === selectedPeer.id) ||
            (msg.sender_id === selectedPeer.id && msg.receiver_id === currentUserId);
          if (matchesPair) {
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            setLastMsgTime((prev) => ({ ...prev, [selectedPeer.id]: msg.created_at }));
            if (msg.sender_id === selectedPeer.id) onClearUnread(selectedPeer.id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, selectedPeer?.id]);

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
    <div className="arcade-glass rounded-2xl flex flex-col h-full min-h-0 overflow-hidden">
      {/* Header */}
      <div className="bp-panel-head px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-sky-400" />
          <span className="font-black text-sm uppercase tracking-wide">Mensagens</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center gap-1 font-bold">
            <Clock className="w-3 h-3" /> 7d
          </span>
        </div>
        <button
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* BARRA DE MULTIPLAS CONVERSAS 1v1 SIMULTANEAS */}
      <div className="bp-peer-bar game-scroll px-3 py-2 border-b border-white/10 bg-black/25 flex gap-1.5 overflow-x-auto overscroll-x-contain shrink-0">
        {allThreads.length === 0 ? (
          <span className="text-[11px] text-zinc-500 py-1">
            Adicione amigos para abrir conversas 1v1.
          </span>
        ) : (
          allThreads.map((peer) => {
            const active = selectedPeer?.id === peer.id;
            const isOnline = onlineUserIds.has(peer.id);
            const unread = unreadCounts[peer.id] || 0;
            return (
              <button
                key={peer.id}
                type="button"
                onClick={() => onSelectPeer(peer)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border transition ${
                  active
                    ? 'bg-violet-600 border-violet-400 text-white shadow'
                    : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isOnline ? 'bg-emerald-400' : 'bg-zinc-500'
                  }`}
                />
                <span className="max-w-[96px] truncate">{peer.username}</span>
                {unread > 0 && !active && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-black">
                    {unread}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Sub-barra da conversa selecionada */}
      {selectedPeer && (
        <div className="px-3 py-1.5 bg-white/[0.03] border-b border-white/5 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-1.5 font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                onlineUserIds.has(selectedPeer.id) ? 'bg-emerald-400' : 'bg-zinc-500'
              }`}
            />
            <span>{selectedPeer.username}</span>
            <span className="text-[10px] text-zinc-400 font-semibold">
              Lv.{selectedPeer.global_level}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onViewProfile(selectedPeer)}
            className="text-[11px] text-violet-300 hover:text-violet-200 flex items-center gap-1 font-semibold"
          >
            <Eye className="w-3 h-3" /> Perfil
          </button>
        </div>
      )}

      {/* Feed de mensagens */}
      <div className="game-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 space-y-2">
        {!selectedPeer ? (
          <div className="text-xs text-zinc-500 text-center mt-8">
            Selecione um jogador na barra acima.
          </div>
        ) : messages.length === 0 ? (
          <div className="text-xs text-zinc-500 text-center mt-8">
            Nenhuma mensagem com {selectedPeer.username} nos últimos 7 dias.
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === currentUserId;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] px-3 py-1.5 rounded-2xl text-xs leading-relaxed ${
                    mine
                      ? 'bg-violet-600 text-white rounded-br-sm'
                      : 'bg-white/10 text-zinc-100 rounded-bl-sm'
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

      {/* Input */}
      {selectedPeer && (
        <form onSubmit={handleSend} className="bp-panel-foot p-2.5 border-t border-white/10 flex gap-2 shrink-0">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={`Mensagem para ${selectedPeer.username}...`}
            className="flex-1 px-3 py-2 rounded-full bg-black/45 border border-white/10 text-xs focus:outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="w-9 h-9 rounded-full arcade-btn-violet flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
