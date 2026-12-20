'use client';

import React, { useState } from 'react';
import { Search, UserPlus, Check, X, MessageSquare, Eye, Users } from 'lucide-react';
import { Friendship, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface FriendsPanelProps {
  currentUserId: string;
  friendships: Friendship[];
  onlineUserIds: Set<string>;
  onRefresh: () => void;
  onViewProfile: (p: Profile) => void;
  onOpenDM: (p: Profile) => void;
  onClose: () => void;
}

export function FriendsPanel({
  currentUserId,
  friendships,
  onlineUserIds,
  onRefresh,
  onViewProfile,
  onOpenDM,
  onClose,
}: FriendsPanelProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const incoming = friendships.filter(
    (f) => f.status === 'pending' && f.addressee_id === currentUserId
  );
  const accepted = friendships
    .filter((f) => f.status === 'accepted' && f.other_profile)
    .sort((a, b) => {
      const aOnline = onlineUserIds.has(a.other_profile!.id) ? 1 : 0;
      const bOnline = onlineUserIds.has(b.other_profile!.id) ? 1 : 0;
      return bOnline - aOnline;
    });

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    const supabase = getSupabase();
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .ilike('username', `%${query.trim()}%`)
      .neq('id', currentUserId)
      .limit(8);
    setResults((data as Profile[]) || []);
  }

  async function sendRequest(targetId: string) {
    setStatusMsg(null);
    const supabase = getSupabase();
    const { error } = await supabase.from('friendships').insert({
      requester_id: currentUserId,
      addressee_id: targetId,
      status: 'pending',
    });
    if (error) {
      setStatusMsg('Já existe pedido ou amizade.');
    } else {
      setStatusMsg('Pedido enviado!');
      onRefresh();
    }
  }

  async function acceptRequest(id: string) {
    const supabase = getSupabase();
    await supabase.from('friendships').update({ status: 'accepted' }).eq('id', id);
    onRefresh();
  }

  async function removeFriendship(id: string) {
    const supabase = getSupabase();
    await supabase.from('friendships').delete().eq('id', id);
    onRefresh();
  }

  return (
    <div className="arcade-glass rounded-2xl flex flex-col h-full min-h-0 overflow-hidden">
      <div className="bp-panel-head px-4 py-3 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wide">
          <Users className="w-4 h-4 text-emerald-400" />
          Amigos ({accepted.length})
        </div>
        <button
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSearch} className="p-3 pb-2 flex gap-1.5 shrink-0">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por apelido..."
          className="flex-1 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs focus:outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          className="px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold"
        >
          <Search className="w-3.5 h-3.5" />
        </button>
      </form>

      {statusMsg && <p className="px-3 text-[11px] text-violet-300 font-semibold">{statusMsg}</p>}

      <div className="game-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-3 pt-1 space-y-2.5">
        {results.length > 0 && (
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 space-y-1.5">
            <div className="text-[10px] uppercase font-black text-zinc-400">Busca</div>
            {results.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold truncate">
                  {u.username} <span className="text-zinc-400">Lv.{u.global_level}</span>
                </span>
                <div className="flex gap-1">
                  <button
                    onClick={() => onViewProfile(u)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => sendRequest(u.id)}
                    className="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-[11px] font-bold flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" /> Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {incoming.length > 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-2.5 space-y-1.5">
            <div className="text-[10px] uppercase font-black text-amber-300">Pedidos</div>
            {incoming.map((req) => (
              <div key={req.id} className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold truncate">{req.other_profile?.username}</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => acceptRequest(req.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => removeFriendship(req.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-red-700 hover:bg-red-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {accepted.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-8">
            Busque um amigo acima para adicionar.
          </p>
        ) : (
          <div className="space-y-1.5">
            {accepted.map((f) => {
              const p = f.other_profile!;
              const isOnline = onlineUserIds.has(p.id);
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isOnline ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-zinc-600'
                      }`}
                    />
                    <div className="truncate">
                      <div className="text-xs font-bold truncate">{p.username}</div>
                      <div className="text-[10px] text-zinc-400">
                        Lv.{p.global_level} • {isOnline ? 'Online' : 'Offline'}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => onViewProfile(p)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300"
                      title="Ver Cartão"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onOpenDM(p)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-violet-600 hover:bg-violet-500 text-white"
                      title="Conversar"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
