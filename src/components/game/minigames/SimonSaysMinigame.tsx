'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

type OrderKind =
  | 'red'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'center'
  | 'jump'
  | 'freeze';

const ORDERS: { kind: OrderKind; label: string; tone: 'red' | 'sky' | 'emerald' | 'amber' | 'violet' }[] = [
  { kind: 'red', label: 'VÁ PARA O VERMELHO!', tone: 'red' },
  { kind: 'blue', label: 'VÁ PARA O AZUL!', tone: 'sky' },
  { kind: 'green', label: 'VÁ PARA O VERDE!', tone: 'emerald' },
  { kind: 'yellow', label: 'VÁ PARA O AMARELO!', tone: 'amber' },
  { kind: 'center', label: 'FIQUE NO CENTRO!', tone: 'violet' },
  { kind: 'jump', label: 'PULE AGORA!', tone: 'amber' },
  { kind: 'freeze', label: 'NÃO SE MEXA!', tone: 'red' },
];

interface SimonPlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  lives: number;
  jumpedInOrder: boolean;
  movedInOrder: boolean;
  score: number;
}

interface SimonSnap {
  timeLeft: number;
  orderIndex: number;
  orderTimer: number;
  evalBanner: string | null;
  players: Record<string, SimonPlayer>;
}

function SimonScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<SimonSnap>;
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
      <ambientLight intensity={0.72} />
      <hemisphereLight args={['#ffffff', '#141428', 0.45]} />
      <directionalLight position={[5, 11, 6]} intensity={0.95} />

      {/* 4 Quadrantes de cores */}
      <mesh position={[-2.6, -0.15, -2.6]}>
        <boxGeometry args={[5.0, 0.3, 5.0]} />
        <meshStandardMaterial color="#ef4444" />
      </mesh>
      <mesh position={[2.6, -0.15, -2.6]}>
        <boxGeometry args={[5.0, 0.3, 5.0]} />
        <meshStandardMaterial color="#3b82f6" />
      </mesh>
      <mesh position={[-2.6, -0.15, 2.6]}>
        <boxGeometry args={[5.0, 0.3, 5.0]} />
        <meshStandardMaterial color="#10b981" />
      </mesh>
      <mesh position={[2.6, -0.15, 2.6]}>
        <boxGeometry args={[5.0, 0.3, 5.0]} />
        <meshStandardMaterial color="#f59e0b" />
      </mesh>

      {/* Zona central */}
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[1.65, 1.65, 0.08, 28]} />
        <meshStandardMaterial color="#8b5cf6" />
      </mesh>

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl || pl.lives <= 0) return null;
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[pl.x, pl.y, pl.z]}
            aimYaw={pl.yaw}
            scale={0.72}
          />
        );
      })}
    </>
  );
}

export function SimonSaysMinigame({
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
    const map: Record<string, SimonPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 1.1,
        y: 0.05,
        z: Math.sin(ang) * 1.1,
        vy: 0,
        yaw: 0,
        lives: 3,
        jumpedInOrder: false,
        movedInOrder: false,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<SimonSnap>({
    timeLeft: durationSec,
    orderIndex: Math.floor(Math.random() * ORDERS.length),
    orderTimer: 3.6,
    evalBanner: null,
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    orderIndex: number;
    orderTimer: number;
    scores: Record<string, number>;
    lives: Record<string, number>;
  }>({
    timeLeft: durationSec,
    orderIndex: snapRef.current.orderIndex,
    orderTimer: 3.6,
    scores: {},
    lives: {},
  });

  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as SimonSnap;
        const sc: Record<string, number> = {};
        const lv: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
          lv[pl.id] = pl.lives;
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          orderIndex: snapRef.current.orderIndex,
          orderTimer: snapRef.current.orderTimer,
          scores: sc,
          lives: lv,
        });
      }
    },
  });

  function checkCompliance(pl: SimonPlayer, kind: OrderKind): boolean {
    if (kind === 'center') return Math.hypot(pl.x, pl.z) <= 1.8;
    if (kind === 'red') return pl.x < 0 && pl.z < 0 && Math.hypot(pl.x, pl.z) > 1.4;
    if (kind === 'blue') return pl.x >= 0 && pl.z < 0 && Math.hypot(pl.x, pl.z) > 1.4;
    if (kind === 'green') return pl.x < 0 && pl.z >= 0 && Math.hypot(pl.x, pl.z) > 1.4;
    if (kind === 'yellow') return pl.x >= 0 && pl.z >= 0 && Math.hypot(pl.x, pl.z) > 1.4;
    if (kind === 'jump') return pl.jumpedInOrder;
    if (kind === 'freeze') return !pl.movedInOrder;
    return true;
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.orderTimer -= dt;

    const list = Object.values(snap.players);
    const currentOrder = ORDERS[snap.orderIndex];

    for (const pl of list) {
      if (pl.lives <= 0) continue;
      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.14) {
        pl.x = Math.max(-4.8, Math.min(4.8, pl.x + mx * 5.2 * dt));
        pl.z = Math.max(-4.8, Math.min(4.8, pl.z + mz * 5.2 * dt));
        pl.yaw = Math.atan2(mx, mz);
        // Da 0.7s de tempo de reacao antes de punir movimento no "NAO SE MEXA"
        if (snap.orderTimer < 2.5) pl.movedInOrder = true;
      }

      if (inp?.actionA && pl.y <= 0.06) {
        pl.vy = 6.8;
        pl.jumpedInOrder = true;
        if (snap.orderTimer < 2.5) pl.movedInOrder = true;
      }

      pl.vy -= 18 * dt;
      pl.y = Math.max(0.05, pl.y + pl.vy * dt);
      if (pl.y <= 0.05) pl.vy = 0;
    }

    if (snap.orderTimer <= 0) {
      for (const pl of list) {
        if (pl.lives <= 0) continue;
        if (checkCompliance(pl, currentOrder.kind)) {
          pl.score += 30;
        } else {
          pl.lives -= 1;
        }
        pl.jumpedInOrder = false;
        pl.movedInOrder = false;
      }
      let nextIdx = Math.floor(Math.random() * ORDERS.length);
      if (nextIdx === snap.orderIndex) nextIdx = (nextIdx + 1) % ORDERS.length;
      snap.orderIndex = nextIdx;
      snap.orderTimer = Math.max(2.3, 3.4 - ((durationSec - snap.timeLeft) / durationSec) * 0.9);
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
      setHud({
        timeLeft: snap.timeLeft,
        orderIndex: snap.orderIndex,
        orderTimer: snap.orderTimer,
        scores: sc,
        lives: lv,
      });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      aliveList.forEach((pl) => {
        pl.score += pl.lives * 20;
      });
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  const ord = ORDERS[hud.orderIndex] || ORDERS[0];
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
      bannerText={`${ord.label} (${hud.orderTimer.toFixed(1)}s)`}
      bannerTone={ord.tone}
      pcHint="WASD/Setas: Mover • Espaço: Pular (Obedeça o Mestre!)"
      actionALabel="Pular"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 10.6, 9.2], fov: 44 }}>
        <SimonScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
