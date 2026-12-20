'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw, Lock, Globe, Users, KeyRound, X, Gamepad2 } from 'lucide-react';
import { Lobby, Profile } from '@/types/database';
import { getSupabase } from '@/lib/supabase/client';

interface LobbyWithMeta extends Lobby {
  host?: Profile;
  participant_count: number;
  isFriendHost: boolean;
  isHostOnline: boolean;
}

interface LobbyBrowserProps {
  friendIds: Set<string>;
  onlineUserIds: Set<string>;
  initialTab?: 'browse' | 'create';
  onClose: () => void;
}

export function LobbyBrowser({
  friendIds,
  onlineUserIds,
  initialTab = 'browse',
  onClose,
}: LobbyBrowserProps) {
  const router = useRouter();
  const [subTab, setSubTab] = useState<'browse' | 'create'>(initialTab);
  const [lobbies, setLobbies] = useState<LobbyWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('Sala da Galera');
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(6);
  const [selectionMode, setSelectionMode] = useState<'vote' | 'random'>('vote');
  const [totalRounds, setTotalRounds] = useState(3);
  const [creating, setCreating] = useState(false);

  async function fetchLobbies() {
    setLoading(true);
    const supabase = getSupabase();
    const { data: rows } = await supabase
      .from('lobbies')
      .select('*, host:profiles!lobbies_host_id_fkey(*), lobby_participants(user_id)')
      .order('created_at', { ascending: false })
      .limit(30);

    const mapped: LobbyWithMeta[] = ((rows as any[]) || []).map((r) => ({
      ...r,
      host: r.host,
      participant_count: Array.isArray(r.lobby_participants) ? r.lobby_participants.length : 0,
      isFriendHost: friendIds.has(r.host_id),
      isHostOnline: onlineUserIds.has(r.host_id),
    }));

    mapped.sort((a, b) => {
      const scoreA = (a.isFriendHost ? 10 : 0) + (a.isHostOnline ? 5 : 0);
      const scoreB = (b.isFriendHost ? 10 : 0) + (b.isHostOnline ? 5 : 0);
      return scoreB - scoreA;
    });

    setLobbies(mapped);
    setLoading(false);
  }

  useEffect(() => {
    fetchLobbies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendIds.size, onlineUserIds.size]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const supabase = getSupabase();
      const { data, error: rpcErr } = await supabase.rpc('create_lobby', {
        p_name: name,
        p_is_public: isPublic,
        p_max_players: maxPlayers,
        p_selection_mode: selectionMode,
        p_total_rounds: totalRounds,
      });
      if (rpcErr) throw rpcErr;
      router.push(`/lobby/${data.id}`);
    } catch (err: any) {
      setError(err.message || 'Erro ao criar sala.');
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin(lobbyId?: string, code?: string) {
    setError(null);
    try {
      const supabase = getSupabase();
      const { data, error: rpcErr } = await supabase.rpc('join_lobby', {
        p_lobby_id: lobbyId || null,
        p_code: code || null,
      });
      if (rpcErr) throw rpcErr;
      if (data.late_join && typeof window !== 'undefined') {
        sessionStorage.setItem(`late_join_${data.lobby_id}`, data.message);
      }
      router.push(`/lobby/${data.lobby_id}`);
    } catch (err: any) {
      setError(err.message || 'Não foi possível entrar.');
    }
  }

  return (
    <div className="bp-modal-wrap fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bp-modal w-full max-w-2xl arcade-glass rounded-2xl overflow-hidden max-h-[calc(100dvh-1rem)] sm:max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="bp-modal-head px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-amber-400" />
            <div className="flex gap-1 p-1 rounded-xl bg-black/40">
              <button
                onClick={() => setSubTab('browse')}
                className={`px-3 py-1 rounded-lg text-xs font-black transition ${
                  subTab === 'browse' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                }`}
              >
                Salas Abertas
              </button>
              <button
                onClick={() => setSubTab('create')}
                className={`px-3 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 ${
                  subTab === 'create' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> Criar Sala
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mx-4 mt-3 p-2.5 rounded-xl bg-red-950/70 border border-red-500/40 text-xs text-red-200 shrink-0">
            {error}
          </div>
        )}

        <div className="bp-modal-body game-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y p-4">
          {subTab === 'browse' ? (
            <div className="space-y-3">
              {/* Barra Codigo + Refresh */}
              <div className="flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Código da sala privada..."
                  maxLength={8}
                  className="flex-1 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-xs uppercase tracking-widest font-mono focus:outline-none focus:border-violet-400"
                />
                <button
                  onClick={() => joinCode.trim() && handleJoin(undefined, joinCode)}
                  className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-black flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Entrar
                </button>
                <button
                  onClick={fetchLobbies}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200"
                  title="Atualizar"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {lobbies.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <p className="text-xs text-zinc-400">Nenhuma sala aberta agora.</p>
                  <button
                    onClick={() => setSubTab('create')}
                    className="px-4 py-2 rounded-xl arcade-btn-gold text-xs font-black"
                  >
                    Criar Primeira Sala
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {lobbies.map((l) => {
                    const inProgress = l.status !== 'waiting';
                    const full = l.participant_count >= l.max_players;
                    return (
                      <div
                        key={l.id}
                        className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          l.isFriendHost && l.isHostOnline
                            ? 'bg-emerald-500/10 border-emerald-400/45'
                            : 'bg-white/5 border-white/10'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {l.is_public ? (
                              <Globe className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-amber-400" />
                            )}
                            <span className="font-black text-sm truncate">{l.name}</span>
                            {l.isFriendHost && (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                  l.isHostOnline
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                    : 'bg-white/10 text-zinc-300'
                                }`}
                              >
                                {l.isHostOnline ? 'Amigo Online' : 'Amigo'}
                              </span>
                            )}
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                inProgress
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-violet-500/20 text-violet-300'
                              }`}
                            >
                              {inProgress ? 'Em Partida' : 'Aberta'}
                            </span>
                          </div>

                          <div className="text-[11px] text-zinc-400 flex items-center gap-2.5">
                            <span>{l.host?.username || '...'}</span>
                            <span className="flex items-center gap-1">
                              <Users className="w-3 h-3" /> {l.participant_count}/{l.max_players}
                            </span>
                            <span>
                              {l.total_rounds}R • {l.selection_mode === 'vote' ? 'Votação' : 'Aleatório'}
                            </span>
                          </div>
                        </div>

                        <button
                          disabled={full}
                          onClick={() => handleJoin(l.id)}
                          className="px-4 py-2 rounded-xl arcade-btn-violet disabled:opacity-40 text-xs font-black"
                        >
                          {full ? 'Lotada' : inProgress ? 'Fila' : 'Entrar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-zinc-400">Nome da Sala</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={40}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-black/45 border border-white/10 text-sm font-semibold focus:outline-none focus:border-violet-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-zinc-400">Acesso</label>
                  <select
                    value={isPublic ? 'public' : 'private'}
                    onChange={(e) => setIsPublic(e.target.value === 'public')}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-black/55 border border-white/10 text-xs font-bold"
                  >
                    <option value="public">Pública</option>
                    <option value="private">Privada (Amigos/Código)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-zinc-400">Jogadores</label>
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-black/55 border border-white/10 text-xs font-bold"
                  >
                    <option value={6}>Até 6 jogadores</option>
                    <option value={5}>Até 5 jogadores</option>
                    <option value={4}>Até 4 jogadores</option>
                    <option value={2}>2 (Teste rápido)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-zinc-400">Seleção de Jogo</label>
                  <select
                    value={selectionMode}
                    onChange={(e) => setSelectionMode(e.target.value as 'vote' | 'random')}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-black/55 border border-white/10 text-xs font-bold"
                  >
                    <option value="vote">Votação (4 opções)</option>
                    <option value="random">Aleatório</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-zinc-400">Rodadas</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={totalRounds}
                    onChange={(e) => setTotalRounds(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-black/55 border border-white/10 text-xs font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full py-3 rounded-xl arcade-btn-gold font-black text-sm uppercase tracking-wider"
              >
                {creating ? 'Criando...' : 'Abrir Sala Agora'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
