'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw, Lock, Globe, Users, KeyRound } from 'lucide-react';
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
}

export function LobbyBrowser({ friendIds, onlineUserIds }: LobbyBrowserProps) {
  const router = useRouter();
  const [lobbies, setLobbies] = useState<LobbyWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Criar sala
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

    // Prioriza amigos online no topo, depois amigos offline, depois publicas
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
      setError(err.message || 'Não foi possível entrar na sala.');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* CRIAR PARTIDA */}
      <form
        onSubmit={handleCreate}
        className="bg-brand-panel border border-brand-border rounded-xl p-4 space-y-3 h-fit"
      >
        <h3 className="font-bold text-sm flex items-center gap-2">
          <Plus className="w-4 h-4 text-brand-accent" /> Criar Partida
        </h3>

        <div>
          <label className="text-xs text-zinc-400">Nome da Sala</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={40}
            className="w-full mt-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-zinc-400">Visibilidade</label>
            <select
              value={isPublic ? 'public' : 'private'}
              onChange={(e) => setIsPublic(e.target.value === 'public')}
              className="w-full mt-1 px-2.5 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
            >
              <option value="public">Pública</option>
              <option value="private">Privada (Amigos/Código)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400">Jogadores</label>
            <select
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              className="w-full mt-1 px-2.5 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
            >
              <option value={4}>Até 4</option>
              <option value={5}>Até 5</option>
              <option value={6}>Até 6</option>
              <option value={2}>2 (Teste rápido)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-zinc-400">Escolha do Jogo</label>
            <select
              value={selectionMode}
              onChange={(e) => setSelectionMode(e.target.value as 'vote' | 'random')}
              className="w-full mt-1 px-2.5 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
            >
              <option value="vote">Votação (4 opções)</option>
              <option value="random">Aleatório</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400">Rodadas</label>
            <input
              type="number"
              min={1}
              max={10}
              value={totalRounds}
              onChange={(e) => setTotalRounds(Number(e.target.value))}
              className="w-full mt-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={creating}
          className="w-full py-2.5 rounded-lg bg-brand-accent hover:bg-violet-500 font-semibold text-sm transition"
        >
          {creating ? 'Criando...' : 'Abrir Lobby'}
        </button>
      </form>

      {/* BUSCAR PARTIDAS + CODIGO */}
      <div className="lg:col-span-2 space-y-3">
        <div className="bg-brand-panel border border-brand-border rounded-xl p-3 flex flex-wrap gap-2 items-center justify-between">
          <div className="flex gap-2 flex-1 min-w-[220px]">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Código da sala privada..."
              maxLength={8}
              className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-brand-border text-sm uppercase tracking-wider"
            />
            <button
              onClick={() => joinCode.trim() && handleJoin(undefined, joinCode)}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" /> Entrar
            </button>
          </div>
          <button
            onClick={fetchLobbies}
            className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
            title="Atualizar salas"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-2">
          {lobbies.length === 0 ? (
            <div className="bg-brand-panel border border-brand-border rounded-xl p-8 text-center text-sm text-zinc-400">
              Nenhuma sala aberta no momento. Crie uma sala ao lado para começar.
            </div>
          ) : (
            lobbies.map((l) => {
              const inProgress = l.status !== 'waiting';
              const full = l.participant_count >= l.max_players;
              return (
                <div
                  key={l.id}
                  className={`bg-brand-panel border rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    l.isFriendHost && l.isHostOnline
                      ? 'border-emerald-500/60'
                      : 'border-brand-border'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {l.is_public ? (
                        <Globe className="w-4 h-4 text-sky-400" />
                      ) : (
                        <Lock className="w-4 h-4 text-amber-400" />
                      )}
                      <span className="font-bold text-sm">{l.name}</span>
                      {l.isFriendHost && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            l.isHostOnline
                              ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/50'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {l.isHostOnline ? 'Amigo Online' : 'Amigo'}
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          inProgress
                            ? 'bg-amber-950/80 text-amber-300 border border-amber-600/40'
                            : 'bg-violet-950 text-violet-300'
                        }`}
                      >
                        {inProgress ? 'Em Partida' : 'Aguardando'}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-400 flex items-center gap-3">
                      <span>Host: {l.host?.username || '...'}</span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {l.participant_count}/{l.max_players}
                      </span>
                      <span>
                        {l.total_rounds} rodadas • {l.selection_mode === 'vote' ? 'Votação' : 'Aleatório'}
                      </span>
                    </div>
                  </div>

                  <button
                    disabled={full}
                    onClick={() => handleJoin(l.id)}
                    className="px-4 py-2 rounded-lg bg-brand-accent hover:bg-violet-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-xs font-bold"
                  >
                    {full ? 'Lotada' : inProgress ? 'Entrar na Fila' : 'Entrar'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
