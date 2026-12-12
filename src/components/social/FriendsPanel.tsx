'use client';

import React, { useState } from 'react';
import { Search, UserPlus, Check, X, MessageSquare, Eye } from 'lucide-react';
import { Friendship, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface FriendsPanelProps {
  currentUserId: string;
  friendships: Friendship[];
  onlineUserIds: Set<string>;
  onRefresh: () => void;
  onViewProfile: (p: Profile) => void;
  onOpenDM: (p: Profile) => void;
}

export function FriendsPanel({
  currentUserId,
  friendships,
  onlineUserIds,
  onRefresh,
  onViewProfile,
  onOpenDM,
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
      setStatusMsg('Já existe pedido ou amizade com este usuário.');
    } else {
      setStatusMsg('Pedido enviado.');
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
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar jogador por apelido..."
          className="flex-1 px-3 py-2 rounded-lg bg-brand-panel border border-brand-border text-sm focus:outline-none focus:border-brand-accent"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-brand-accent hover:bg-violet-500 text-sm font-semibold flex items-center gap-1.5"
        >
          <Search className="w-4 h-4" /> Buscar
        </button>
      </form>

      {statusMsg && <p className="text-xs text-violet-300">{statusMsg}</p>}

      {results.length > 0 && (
        <div className="bg-brand-panel border border-brand-border rounded-xl p-3 space-y-2">
          <div className="text-xs text-zinc-400 font-medium">Resultados</div>
          {results.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 py-1">
              <div className="text-sm font-medium">
                {u.username}{' '}
                <span className="text-xs text-zinc-400">Lv. {u.global_level}</span>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => onViewProfile(u)}
                  className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                  title="Ver perfil"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  onClick={() => sendRequest(u.id)}
                  className="px-2.5 py-1 rounded bg-brand-accent hover:bg-violet-500 text-xs font-semibold flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {incoming.length > 0 && (
        <div className="bg-brand-panel border border-amber-500/40 rounded-xl p-3 space-y-2">
          <div className="text-xs font-semibold text-amber-300">Pedidos pendentes</div>
          {incoming.map((req) => (
            <div key={req.id} className="flex items-center justify-between gap-2">
              <span className="text-sm">{req.other_profile?.username || 'Jogador'}</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => acceptRequest(req.id)}
                  className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  onClick={() => removeFriendship(req.id)}
                  className="p-1.5 rounded bg-red-700 hover:bg-red-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bg-brand-panel border border-brand-border rounded-xl p-3 space-y-2">
        <div className="text-xs text-zinc-400 font-medium">
          Amigos ({accepted.length}) — Online primeiro
        </div>
        {accepted.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3">Nenhum amigo adicionado ainda.</p>
        ) : (
          accepted.map((f) => {
            const p = f.other_profile!;
            const isOnline = onlineUserIds.has(p.id);
            return (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-zinc-900/60 border border-zinc-800"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isOnline ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-zinc-600'
                    }`}
                  />
                  <div className="truncate">
                    <div className="text-sm font-semibold truncate">{p.username}</div>
                    <div className="text-[11px] text-zinc-400">
                      Lv. {p.global_level} • {isOnline ? 'Online' : 'Offline'}
                    </div>
                  </div>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button
                    onClick={() => onViewProfile(p)}
                    className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                    title="Cartão de perfil"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onOpenDM(p)}
                    className="p-1.5 rounded bg-brand-accent/80 hover:bg-brand-accent text-white"
                    title="Mensagem privada"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => removeFriendship(f.id)}
                    className="p-1.5 rounded bg-zinc-900 hover:bg-red-900/70 text-zinc-500 hover:text-red-300"
                    title="Remover amigo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
