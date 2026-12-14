'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const GRID = 7;
const TILE_SIZE = 1.42;
const HALF = ((GRID - 1) * TILE_SIZE) / 2;

interface FloorPlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  alive: boolean;
  grounded: boolean;
  score: number;
}

interface FloorSnap {
  timeLeft: number;
  // 0 = intacto, >0 = piscando (tempo restante), -1 = caiu
  tiles: number[];
  players: Record<string, FloorPlayer>;
}

function FallingFloorScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<FloorSnap>;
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
      <hemisphereLight args={['#a5f3fc', '#141428', 0.45]} />
      <directionalLight position={[5, 11, 5]} intensity={1.0} />

      {/* Grade de blocos */}
      {snap.tiles.map((stateVal, idx) => {
        if (stateVal < 0) return null;
        const r = Math.floor(idx / GRID);
        const c = idx % GRID;
        const x = c * TILE_SIZE - HALF;
        const z = r * TILE_SIZE - HALF;
        const warning = stateVal > 0;
        const color = warning
          ? stateVal < 0.35
            ? '#ef4444'
            : '#f59e0b'
          : (r + c) % 2 === 0
          ? '#3b82f6'
          : '#6366f1';

        return (
          <mesh key={idx} position={[x, warning ? -0.18 : -0.12, z]}>
            <boxGeometry args={[TILE_SIZE - 0.1, 0.24, TILE_SIZE - 0.1]} />
            <meshStandardMaterial color={color} roughness={0.45} />
          </mesh>
        );
      })}

      {/* Avatares */}
      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl || pl.y < -5) return null;
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[pl.x, pl.y, pl.z]}
            aimYaw={pl.yaw}
            scale={0.68}
          />
        );
      })}
    </>
  );
}

export function FallingFloorMinigame({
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

  const initialPlayers = useMemo(() => {
    const map: Record<string, FloorPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      const dist = active.length > 1 ? 2.6 : 0;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * dist,
        y: 0.05,
        z: Math.sin(ang) * dist,
        vy: 0,
        yaw: 0,
        alive: true,
        grounded: true,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<FloorSnap>({
    timeLeft: durationSec,
    tiles: new Array(GRID * GRID).fill(0),
    players: initialPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    scores: Record<string, number>;
    eliminated: Record<string, boolean>;
  }>({ timeLeft: durationSec, scores: {}, eliminated: {} });

  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as FloorSnap;
        const sc: Record<string, number> = {};
        const el: Record<string, boolean> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
          el[pl.id] = !pl.alive;
        });
        setHud({ timeLeft: snapRef.current.timeLeft, scores: sc, eliminated: el });
      }
    },
  });

  function getTileIndex(x: number, z: number): number {
    const c = Math.round((x + HALF) / TILE_SIZE);
    const r = Math.round((z + HALF) / TILE_SIZE);
    if (c < 0 || c >= GRID || r < 0 || r >= GRID) return -1;
    const tx = c * TILE_SIZE - HALF;
    const tz = r * TILE_SIZE - HALF;
    if (Math.abs(x - tx) > TILE_SIZE * 0.56 || Math.abs(z - tz) > TILE_SIZE * 0.56) return -1;
    return r * GRID + c;
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    // Atualiza contagem regressiva dos pisos tocados
    for (let i = 0; i < snap.tiles.length; i++) {
      if (snap.tiles[i] > 0) {
        snap.tiles[i] -= dt;
        if (snap.tiles[i] <= 0) {
          snap.tiles[i] = -1;
        }
      }
    }

    const list = Object.values(snap.players);
    for (const pl of list) {
      if (!pl.alive) {
        pl.y = Math.max(-6, pl.y - 14 * dt);
        continue;
      }

      pl.score += dt * 10;
      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);
      const speed = 4.6;

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * speed * dt;
        pl.z += mz * speed * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      if (inp?.actionA && pl.grounded) {
        pl.vy = 6.6;
        pl.grounded = false;
      }

      pl.vy -= 18 * dt;
      pl.y += pl.vy * dt;

      const idx = getTileIndex(pl.x, pl.z);
      const hasSolidTile = idx >= 0 && snap.tiles[idx] >= 0;

      if (pl.y <= 0.02 && pl.vy <= 0 && hasSolidTile && pl.y > -0.6) {
        pl.y = 0.02;
        pl.vy = 0;
        pl.grounded = true;
        if (snap.tiles[idx] === 0) {
          snap.tiles[idx] = 0.8; // 0.8s para sumir
        }
      } else if (!hasSolidTile && pl.y <= 0.02) {
        pl.grounded = false;
      }

      if (pl.y < -2.6) {
        pl.alive = false;
      }
    }

    const aliveList = list.filter((p) => p.alive);
    const shouldEnd =
      snap.timeLeft <= 0 || (list.length > 1 && aliveList.length <= 1) || aliveList.length === 0;

    const now = performance.now();
    if (now - lastBcast.current >= 60 || shouldEnd) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      const el: Record<string, boolean> = {};
      list.forEach((pl) => {
        sc[pl.id] = Math.round(pl.score);
        el[pl.id] = !pl.alive;
      });
      setHud({ timeLeft: snap.timeLeft, scores: sc, eliminated: el });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      if (aliveList.length === 1 && list.length > 1) aliveList[0].score += 75;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, hud.eliminated)}
      isSpectator={isSpectator}
      pcHint="WASD/Setas: Correr • Espaço: Pular vãos"
      actionALabel="Pular"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 10.2, 9.6], fov: 44 }}>
        <FallingFloorScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
