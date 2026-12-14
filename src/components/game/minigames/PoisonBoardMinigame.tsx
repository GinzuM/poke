'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const TOTAL_TILES = 16; // 4x4
const GRID = 4;
const SPACING = 1.65;
const HALF = ((GRID - 1) * SPACING) / 2;

interface PublicTile {
  id: number;
  // NUNCA envia se esta envenenada antes da revelacao!
  status: 'hidden' | 'revealed_safe' | 'revealed_poison' | 'removed';
}

interface PoisonSnap {
  timeLeft: number;
  round: number;
  phase: 'pick' | 'reveal';
  phaseTimer: number;
  tiles: PublicTile[];
  alive: Record<string, boolean>;
  pickedCount: number;
  pickedByMe?: Record<string, boolean>; // apenas booleano se ja escolheu (sem vazar qual!)
  revealedPicks: Record<string, number>; // so preenchido na fase 'reveal'
  scores: Record<string, number>;
  banner: string;
}

function PoisonScene({
  snapRef,
  participants,
  myPick,
  onSelectTile,
  onTick,
}: {
  snapRef: React.MutableRefObject<PoisonSnap>;
  participants: MinigameProps['participants'];
  myPick: number | null;
  onSelectTile: (id: number) => void;
  onTick: (dt: number) => void;
}) {
  const [, setR] = useState(0);
  const acc = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onTick(dt);
    acc.current += dt;
    if (acc.current >= 0.05) {
      acc.current = 0;
      setR((v) => (v + 1) % 10000);
    }
  });

  const snap = snapRef.current;
  const active = participants.filter((p) => p.role === 'active');

  return (
    <>
      <ambientLight intensity={0.72} />
      <hemisphereLight args={['#c4b5fd', '#141428', 0.45]} />
      <directionalLight position={[5, 11, 6]} intensity={1.0} />

      {/* Mesa 3D */}
      <mesh position={[0, -0.35, 0]}>
        <boxGeometry args={[8.4, 0.6, 8.4]} />
        <meshStandardMaterial color="#1f1a38" roughness={0.65} />
      </mesh>

      {/* 16 Tampas / Feijoes */}
      {snap.tiles.map((tile) => {
        if (tile.status === 'removed') return null;
        const r = Math.floor(tile.id / GRID);
        const c = tile.id % GRID;
        const x = c * SPACING - HALF;
        const z = r * SPACING - HALF;
        const isMyPick = snap.phase === 'pick' && myPick === tile.id;
        const revealed = tile.status !== 'hidden';
        const isPoison = tile.status === 'revealed_poison';

        return (
          <group
            key={tile.id}
            position={[x, 0, z]}
            onPointerDown={(e) => {
              // PointerDown (e nao Click) para responder no toque/clique,
              // sem esperar soltar o dedo/mouse.
              e.stopPropagation();
              if (snap.phase === 'pick' && tile.status === 'hidden') {
                onSelectTile(tile.id);
              }
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              if (snap.phase === 'pick' && tile.status === 'hidden') {
                document.body.style.cursor = 'pointer';
              }
            }}
            onPointerOut={() => {
              document.body.style.cursor = '';
            }}
          >
            {/* Pratinho base */}
            <mesh position={[0, 0.02, 0]}>
              <cylinderGeometry args={[0.58, 0.62, 0.08, 20]} />
              <meshStandardMaterial color={isMyPick ? '#fbbf24' : '#312e81'} />
            </mesh>

            {/* Tampa fechada OU conteudo revelado */}
            {!revealed ? (
              <mesh position={[0, 0.25, 0]}>
                <sphereGeometry args={[0.48, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                <meshToonMaterial color={isMyPick ? '#8b5cf6' : '#6366f1'} />
              </mesh>
            ) : (
              <mesh position={[0, 0.22, 0]}>
                <sphereGeometry args={[0.3, 14, 14]} />
                <meshBasicMaterial color={isPoison ? '#a855f7' : '#10b981'} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Avatares ao redor da mesa (ou em cima da peca revelada) */}
      {active.map((p, idx) => {
        const isAlive = snap.alive[p.user_id];
        const revTile = snap.phase === 'reveal' ? snap.revealedPicks[p.user_id] : undefined;
        let x = 0;
        let z = 0;
        if (typeof revTile === 'number') {
          const r = Math.floor(revTile / GRID);
          const c = revTile % GRID;
          x = c * SPACING - HALF;
          z = r * SPACING - HALF + 0.35;
        } else {
          const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
          x = Math.cos(ang) * 4.8;
          z = Math.sin(ang) * 4.8;
        }
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[x, isAlive ? 0.05 : -0.35, z]}
            rotation={[0, Math.atan2(-x, -z), 0]}
            scale={isAlive ? 0.65 : 0.45}
          />
        );
      })}
    </>
  );
}

export function PoisonBoardMinigame({
  durationSec,
  channel,
  currentUserId,
  hostId,
  participants,
  isSpectator,
  onFinishRound,
}: MinigameProps) {
  const active = useMemo(
    () => participants.filter((p) => p.role === 'active'),
    [participants]
  );

  // HARDENING: conjunto de pecas envenenadas fica APENAS na memoria do Host!
  const secretPoisonSetRef = useRef<Set<number>>(new Set());
  const secretPicksRef = useRef<Record<string, number>>({});

  const initSnap = useMemo<PoisonSnap>(() => {
    const alive: Record<string, boolean> = {};
    const scores: Record<string, number> = {};
    active.forEach((p) => {
      alive[p.user_id] = true;
      scores[p.user_id] = 20;
    });
    const tiles: PublicTile[] = Array.from({ length: TOTAL_TILES }, (_, id) => ({
      id,
      status: 'hidden',
    }));
    return {
      timeLeft: durationSec,
      round: 1,
      phase: 'pick',
      phaseTimer: 9.0,
      tiles,
      alive,
      pickedCount: 0,
      pickedByMe: {},
      revealedPicks: {},
      scores,
      banner: 'ESCOLHA UMA TAMPA EM SEGREDO!',
    };
  }, [active, durationSec]);

  // Sorteia 4 pecas envenenadas apenas no Host
  const seededPoisonRef = useRef(false);
  if (!seededPoisonRef.current && currentUserId === hostId) {
    seededPoisonRef.current = true;
    const poisonCount = Math.min(5, Math.max(3, active.length));
    while (secretPoisonSetRef.current.size < poisonCount) {
      secretPoisonSetRef.current.add(Math.floor(Math.random() * TOTAL_TILES));
    }
  }

  const snapRef = useRef<PoisonSnap>(initSnap);
  const [myPick, setMyPick] = useState<number | null>(null);
  const [hud, setHud] = useState<PoisonSnap>(initSnap);
  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    enableMovementInput: false,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        const prevRound = snapRef.current.round;
        snapRef.current = pkt.payload as PoisonSnap;
        if (snapRef.current.round !== prevRound) setMyPick(null);
        setHud({ ...snapRef.current });
      } else if (pkt.type === 'pick' && isHost) {
        const snap = snapRef.current;
        if (snap.phase !== 'pick') return;
        if (!snap.alive[pkt.from]) return;
        const tile = snap.tiles[pkt.value];
        if (!tile || tile.status !== 'hidden') return;
        secretPicksRef.current[pkt.from] = pkt.value;
        snap.pickedByMe = { ...(snap.pickedByMe || {}), [pkt.from]: true };
        snap.pickedCount = Object.keys(secretPicksRef.current).length;
      }
    },
  });

  function handleSelectTile(id: number) {
    if (isSpectator || finishedRef.current) return;
    if (snapRef.current.phase !== 'pick' || !snapRef.current.alive[currentUserId]) return;
    if (snapRef.current.tiles[id]?.status !== 'hidden') return;
    setMyPick(id);
    transportRef.current?.sendToHost({ type: 'pick', from: currentUserId, value: id });
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.phaseTimer -= dt;

    const aliveIds = active.map((p) => p.user_id).filter((id) => snap.alive[id]);

    if (snap.phase === 'pick') {
      const everyonePicked = aliveIds.length > 0 && aliveIds.every((id) => typeof secretPicksRef.current[id] === 'number');
      if (everyonePicked || snap.phaseTimer <= 0) {
        // Atribui peca aleatoria para quem nao escolheu a tempo
        const hiddenTiles = snap.tiles.filter((t) => t.status === 'hidden').map((t) => t.id);
        for (const uid of aliveIds) {
          if (typeof secretPicksRef.current[uid] !== 'number' && hiddenTiles.length > 0) {
            secretPicksRef.current[uid] =
              hiddenTiles[Math.floor(Math.random() * hiddenTiles.length)];
          }
        }

        // Revela simultaneamente todas as pecas escolhidas nesta rodada
        snap.phase = 'reveal';
        snap.phaseTimer = 3.2;
        snap.revealedPicks = { ...secretPicksRef.current };

        const pickedTileSet = new Set(Object.values(secretPicksRef.current));
        pickedTileSet.forEach((tid) => {
          const isPoison = secretPoisonSetRef.current.has(tid);
          snap.tiles[tid].status = isPoison ? 'revealed_poison' : 'revealed_safe';
        });

        let poisonedThisRound = 0;
        for (const uid of aliveIds) {
          const tid = secretPicksRef.current[uid];
          if (secretPoisonSetRef.current.has(tid)) {
            snap.alive[uid] = false;
            poisonedThisRound += 1;
          } else {
            snap.scores[uid] = (snap.scores[uid] || 0) + 45;
          }
        }

        const remainingAlive = active.map((p) => p.user_id).filter((id) => snap.alive[id]);
        if (remainingAlive.length === 0 && aliveIds.length > 1) {
          // Empate se os ultimos morreram juntos na mesma rodada!
          aliveIds.forEach((uid) => {
            snap.scores[uid] = (snap.scores[uid] || 0) + 30;
          });
          snap.banner = 'VENENO DUPLO! EMPATE!';
        } else if (poisonedThisRound > 0) {
          snap.banner = `${poisonedThisRound} ELIMINADO(S) PELO VENENO!`;
        } else {
          snap.banner = 'TODOS ESCAPARAM! TAMPAS REMOVIDAS.';
        }
      }
    } else if (snap.phase === 'reveal' && snap.phaseTimer <= 0) {
      // Remove as tampas reveladas do tabuleiro para diminuir opcoes na proxima rodada
      snap.tiles.forEach((t) => {
        if (t.status === 'revealed_safe' || t.status === 'revealed_poison') {
          t.status = 'removed';
        }
      });

      const remainingHidden = snap.tiles.filter((t) => t.status === 'hidden');
      const remainingAlive = active.map((p) => p.user_id).filter((id) => snap.alive[id]);

      const shouldEnd =
        snap.timeLeft <= 0 ||
        remainingHidden.length === 0 ||
        (active.length > 1 && remainingAlive.length <= 1) ||
        remainingAlive.length === 0;

      if (shouldEnd) {
        if (remainingAlive.length === 1 && active.length > 1) {
          snap.scores[remainingAlive[0]] = (snap.scores[remainingAlive[0]] || 0) + 80;
        }
        finishedRef.current = true;
        transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
        onFinishRound(
          active.map((p) => ({ user_id: p.user_id, points: snap.scores[p.user_id] || 0 }))
        );
        return;
      }

      // Garante pelo menos 1 veneno restante se ainda houver pecas suficientes
      const remainingPoisons = remainingHidden.filter((t) => secretPoisonSetRef.current.has(t.id));
      if (remainingPoisons.length === 0 && remainingHidden.length >= 2) {
        secretPoisonSetRef.current.add(
          remainingHidden[Math.floor(Math.random() * remainingHidden.length)].id
        );
      }

      secretPicksRef.current = {};
      snap.round += 1;
      snap.phase = 'pick';
      snap.phaseTimer = 9.0;
      snap.pickedCount = 0;
      snap.pickedByMe = {};
      snap.revealedPicks = {};
      snap.banner = `RODADA ${snap.round}: ESCOLHA EM SEGREDO!`;
      setMyPick(null);
    }

    const now = performance.now();
    if (now - lastBcast.current >= 110) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      setHud({ ...snap });
    }
  }

  const eliminated: Record<string, boolean> = {};
  active.forEach((p) => {
    eliminated[p.user_id] = !hud.alive[p.user_id];
  });

  const canPickNow = !isSpectator && hud.phase === 'pick' && hud.alive[currentUserId];

  return (
    <GameHudShell
      timeLeft={hud.phaseTimer}
      scores={buildScoreList(participants, hud.scores, eliminated)}
      isSpectator={isSpectator}
      bannerText={hud.banner}
      bannerTone={hud.phase === 'reveal' ? 'amber' : 'violet'}
      pcHint="Clique em uma tampa 3D ou use o painel inferior para escolher em segredo"
      showTouchControls={false}
      overlayExtra={
        canPickNow ? (
          <div className="absolute bottom-7 left-1/2 -translate-x-1/2 z-30 arcade-glass rounded-2xl p-2 flex flex-wrap justify-center gap-1.5 max-w-md">
            {hud.tiles
              .filter((t) => t.status === 'hidden')
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTile(t.id)}
                  className={`w-9 h-9 rounded-xl font-black text-xs border transition ${
                    myPick === t.id
                      ? 'bg-amber-400 text-zinc-950 border-white scale-105'
                      : 'bg-white/10 hover:bg-violet-600 text-white border-white/15'
                  }`}
                >
                  {t.id + 1}
                </button>
              ))}
          </div>
        ) : null
      }
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 9.6, 8.6], fov: 44 }}>
        <PoisonScene
          snapRef={snapRef}
          participants={participants}
          myPick={myPick}
          onSelectTile={handleSelectTile}
          onTick={onTick}
        />
      </Canvas>
    </GameHudShell>
  );
}
