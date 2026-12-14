'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

interface FallingBlock {
  id: number;
  x: number;
  z: number;
  y: number;
  size: number;
  warning: number; // >0 = sombra piscando antes de despencar
}

interface RainPlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  lives: number;
  invuln: number;
  score: number;
}

interface RainSnap {
  timeLeft: number;
  safeHalf: number;
  blocks: FallingBlock[];
  players: Record<string, RainPlayer>;
}

function BlockRainScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<RainSnap>;
  participants: MinigameProps['participants'];
  onTick: (dt: number) => void;
}) {
  const [, setR] = useState(0);
  const acc = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onTick(dt);
    acc.current += dt;
    if (acc.current >= 0.033) {
      acc.current = 0;
      setR((v) => (v + 1) % 10000);
    }
  });

  const snap = snapRef.current;
  const active = participants.filter((p) => p.role === 'active');

  return (
    <>
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#fca5a5', '#141428', 0.45]} />
      <directionalLight position={[5, 12, 6]} intensity={1.0} />

      {/* Mar de Lava em volta */}
      <mesh position={[0, -0.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 28]} />
        <meshBasicMaterial color="#dc2626" />
      </mesh>

      {/* Plataforma segura que encolhe */}
      <mesh position={[0, -0.18, 0]}>
        <boxGeometry args={[snap.safeHalf * 2, 0.36, snap.safeHalf * 2]} />
        <meshStandardMaterial color="#1f1c38" roughness={0.7} />
      </mesh>

      {/* Blocos e sombras de aviso */}
      {snap.blocks.map((b) => (
        <group key={b.id}>
          {/* Sombra vermelha telegrafada no chao */}
          <mesh position={[b.x, 0.02, b.z]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[b.size * 0.25, b.size * 0.62, 16]} />
            <meshBasicMaterial color={b.warning > 0 ? '#fbbf24' : '#ef4444'} />
          </mesh>
          {/* Bloco despencando */}
          {b.warning <= 0 && (
            <mesh position={[b.x, b.y, b.z]}>
              <boxGeometry args={[b.size, b.size, b.size]} />
              <meshStandardMaterial color="#f97316" roughness={0.4} />
            </mesh>
          )}
        </group>
      ))}

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl || pl.lives <= 0) return null;
        if (pl.invuln > 0 && Math.floor(pl.invuln * 14) % 2 === 0) return null;
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[pl.x, pl.y, pl.z]}
            aimYaw={pl.yaw}
            scale={0.7}
          />
        );
      })}
    </>
  );
}

export function BlockRainMinigame({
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

  const initPlayers = useMemo(() => {
    const map: Record<string, RainPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 2.2,
        y: 0.02,
        z: Math.sin(ang) * 2.2,
        vy: 0,
        yaw: 0,
        lives: 3,
        invuln: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<RainSnap>({
    timeLeft: durationSec,
    safeHalf: 5.5,
    blocks: [],
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    scores: Record<string, number>;
    lives: Record<string, number>;
  }>({ timeLeft: durationSec, scores: {}, lives: {} });

  const nextBlockId = useRef(1);
  const spawnTimer = useRef(0.5);
  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as RainSnap;
        const sc: Record<string, number> = {};
        const lv: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
          lv[pl.id] = pl.lives;
        });
        setHud({ timeLeft: snapRef.current.timeLeft, scores: sc, lives: lv });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    const progress = (durationSec - snap.timeLeft) / durationSec;
    snap.safeHalf = Math.max(2.3, 5.5 - progress * 2.9);

    // Spawn acelerando
    spawnTimer.current -= dt;
    if (spawnTimer.current <= 0) {
      spawnTimer.current = Math.max(0.24, 0.72 - progress * 0.42);
      const half = snap.safeHalf - 0.5;
      snap.blocks.push({
        id: nextBlockId.current++,
        x: (Math.random() * 2 - 1) * half,
        z: (Math.random() * 2 - 1) * half,
        y: 11.5,
        size: 1.05 + Math.random() * 0.45,
        warning: 0.75,
      });
    }

    // Atualiza blocos
    for (let i = snap.blocks.length - 1; i >= 0; i--) {
      const b = snap.blocks[i];
      if (b.warning > 0) {
        b.warning -= dt;
      } else {
        b.y -= 17.5 * dt;
        if (b.y < -1.2) {
          snap.blocks.splice(i, 1);
        }
      }
    }

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (pl.lives <= 0) continue;
      pl.score += dt * 10;
      pl.invuln = Math.max(0, pl.invuln - dt);

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * 4.8 * dt;
        pl.z += mz * 4.8 * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      if (inp?.actionA && pl.y <= 0.04) {
        pl.vy = 6.8;
      }

      pl.vy -= 18 * dt;
      pl.y = Math.max(0.02, pl.y + pl.vy * dt);
      if (pl.y <= 0.02) pl.vy = 0;

      // Dano da lava nas bordas
      if (
        pl.invuln <= 0 &&
        (Math.abs(pl.x) > snap.safeHalf + 0.1 || Math.abs(pl.z) > snap.safeHalf + 0.1)
      ) {
        pl.lives -= 1;
        pl.invuln = 1.4;
        pl.x = Math.max(-snap.safeHalf + 0.6, Math.min(snap.safeHalf - 0.6, pl.x));
        pl.z = Math.max(-snap.safeHalf + 0.6, Math.min(snap.safeHalf - 0.6, pl.z));
      }

      // Colisao com blocos caindo
      if (pl.invuln <= 0) {
        for (const b of snap.blocks) {
          if (b.warning > 0) continue;
          if (
            b.y < pl.y + 1.1 &&
            b.y + b.size * 0.5 > pl.y &&
            Math.abs(pl.x - b.x) < b.size * 0.58 &&
            Math.abs(pl.z - b.z) < b.size * 0.58
          ) {
            pl.lives -= 1;
            pl.invuln = 1.4;
            break;
          }
        }
      }
    }

    const aliveList = list.filter((p) => p.lives > 0);
    const shouldEnd =
      snap.timeLeft <= 0 || (list.length > 1 && aliveList.length <= 1) || aliveList.length === 0;

    const now = performance.now();
    if (now - lastBcast.current >= 60 || shouldEnd) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      const lv: Record<string, number> = {};
      list.forEach((pl) => {
        sc[pl.id] = Math.round(pl.score);
        lv[pl.id] = pl.lives;
      });
      setHud({ timeLeft: snap.timeLeft, scores: sc, lives: lv });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      aliveList.forEach((pl) => {
        pl.score += pl.lives * 25;
      });
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  const eliminated: Record<string, boolean> = {};
  Object.entries(hud.lives).forEach(([id, lv]) => {
    eliminated[id] = lv <= 0;
  });

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(
        participants,
        hud.scores,
        eliminated,
        (val, uid) => `${'♥'.repeat(Math.max(0, hud.lives[uid] ?? 3))} ${val}`
      )}
      isSpectator={isSpectator}
      pcHint="WASD/Setas: Desviar dos blocos e da lava • Espaço: Pular"
      actionALabel="Pular"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 10.2, 9.8], fov: 44 }}>
        <BlockRainScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
