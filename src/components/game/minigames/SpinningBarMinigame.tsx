'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

interface BarPlayer {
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

interface BarSnap {
  timeLeft: number;
  angle1: number;
  angle2: number;
  players: Record<string, BarPlayer>;
}

const RING_R = 5.2;

function SpinningBarScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<BarSnap>;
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
      <hemisphereLight args={['#c4b5fd', '#141428', 0.45]} />
      <directionalLight position={[5, 10, 6]} intensity={1.0} />

      {/* Plataforma */}
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[RING_R, RING_R, 0.5, 40]} />
        <meshStandardMaterial color="#1a1736" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[RING_R, 0.12, 10, 48]} />
        <meshBasicMaterial color="#8b5cf6" />
      </mesh>

      {/* Eixo central */}
      <mesh position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.65, 0.75, 1.5, 20]} />
        <meshStandardMaterial color="#312e81" />
      </mesh>

      {/* Barra 1 (amarela, giro horario) */}
      <group rotation={[0, snap.angle1, 0]}>
        <mesh position={[RING_R * 0.5, 0.36, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.14, 0.14, RING_R, 12]} />
          <meshBasicMaterial color="#fbbf24" />
        </mesh>
      </group>

      {/* Barra 2 (vermelha, sentido oposto) */}
      <group rotation={[0, snap.angle2, 0]}>
        <mesh position={[RING_R * 0.5, 0.36, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.15, 0.15, RING_R, 12]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      </group>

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

export function SpinningBarMinigame({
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
    const map: Record<string, BarPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 3.1,
        y: 0.02,
        z: Math.sin(ang) * 3.1,
        vy: 0,
        yaw: 0,
        lives: 3,
        invuln: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<BarSnap>({
    timeLeft: durationSec,
    angle1: 0,
    angle2: Math.PI,
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    scores: Record<string, number>;
    lives: Record<string, number>;
  }>({ timeLeft: durationSec, scores: {}, lives: {} });

  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as BarSnap;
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

  function hitsBar(pl: BarPlayer, angle: number): boolean {
    if (pl.y > 0.56) return false;
    // Vetor da barra (em Three.js rotation Y gira +X para -Z)
    const bx = Math.cos(angle);
    const bz = -Math.sin(angle);
    const proj = pl.x * bx + pl.z * bz;
    if (proj < 0.7 || proj > RING_R) return false;
    const perp = Math.abs(pl.x * -bz + pl.z * bx);
    return perp < 0.42;
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    const progress = (durationSec - snap.timeLeft) / durationSec;
    snap.angle1 += (1.45 + progress * 2.1) * dt;
    snap.angle2 -= (0.95 + progress * 1.6) * dt;

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (pl.lives <= 0) continue;
      pl.score += dt * 10;
      pl.invuln = Math.max(0, pl.invuln - dt);

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * 4.5 * dt;
        pl.z += mz * 4.5 * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      if (inp?.actionA && pl.y <= 0.04) {
        pl.vy = 7.4;
      }

      pl.vy -= 19 * dt;
      pl.y = Math.max(0.02, pl.y + pl.vy * dt);
      if (pl.y <= 0.02) pl.vy = 0;

      // Mantem entre eixo central e borda
      const r = Math.hypot(pl.x, pl.z);
      if (r < 1.15 && r > 0.001) {
        pl.x = (pl.x / r) * 1.15;
        pl.z = (pl.z / r) * 1.15;
      } else if (r > RING_R - 0.45) {
        pl.x = (pl.x / r) * (RING_R - 0.45);
        pl.z = (pl.z / r) * (RING_R - 0.45);
      }

      if (pl.invuln <= 0 && (hitsBar(pl, snap.angle1) || hitsBar(pl, snap.angle2))) {
        pl.lives -= 1;
        pl.invuln = 1.4;
        pl.vy = 4.2;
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
      pcHint="WASD/Setas: Mover • Espaço: Pular as barras"
      actionALabel="Pular"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 8.8, 9.2], fov: 44 }}>
        <SpinningBarScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
