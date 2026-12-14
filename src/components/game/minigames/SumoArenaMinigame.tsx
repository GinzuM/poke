'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';
import { PEDESTAL_COLORS } from '@/lib/catalog';

interface SumoPlayer {
  id: string;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  yaw: number;
  alive: boolean;
  dashCd: number;
  dashTime: number;
  lastHitBy: string | null;
  score: number;
}

interface SumoSnap {
  timeLeft: number;
  radius: number;
  players: Record<string, SumoPlayer>;
}

function SumoScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<SumoSnap>;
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

      {/* Mar de lava / abismo abaixo */}
      <mesh position={[0, -3.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial color="#1b0918" />
      </mesh>

      {/* Plataforma circular que encolhe */}
      <group>
        <mesh position={[0, -0.3, 0]}>
          <cylinderGeometry args={[snap.radius, snap.radius * 0.96, 0.6, 40]} />
          <meshStandardMaterial color="#1f1c3a" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[snap.radius, 0.1, 10, 48]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[snap.radius * 0.45, snap.radius * 0.48, 36]} />
          <meshBasicMaterial color="#8b5cf6" />
        </mesh>
      </group>

      {active.map((p, idx) => {
        const sp = snap.players[p.user_id];
        if (!sp || sp.y < -4) return null;
        return (
          <group key={p.user_id} position={[sp.x, sp.y, sp.z]}>
            {/* Anel de identificacao / aura de dash */}
            <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.38, sp.dashTime > 0 ? 0.62 : 0.48, 20]} />
              <meshBasicMaterial
                color={sp.dashTime > 0 ? '#fbbf24' : PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length]}
              />
            </mesh>
            <ChibiAvatar3D
              config={p.profile?.avatar_config}
              position={[0, 0.04, 0]}
              aimYaw={sp.yaw}
              scale={0.72}
            />
          </group>
        );
      })}
    </>
  );
}

export function SumoArenaMinigame({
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
    const map: Record<string, SumoPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      const dist = active.length > 1 ? 3.0 : 0;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        y: 0,
        vx: 0,
        vz: 0,
        yaw: Math.atan2(-Math.cos(ang), -Math.sin(ang)),
        alive: true,
        dashCd: 0,
        dashTime: 0,
        lastHitBy: null,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<SumoSnap>({
    timeLeft: durationSec,
    radius: 5.8,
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
        snapRef.current = pkt.payload as SumoSnap;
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

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.radius = Math.max(2.0, 5.8 - ((durationSec - snap.timeLeft) / durationSec) * 3.4);

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (!pl.alive) {
        pl.y = Math.max(-5, pl.y - 12 * dt);
        continue;
      }

      pl.score += dt * 5;
      pl.dashCd = Math.max(0, pl.dashCd - dt);
      pl.dashTime = Math.max(0, pl.dashTime - dt);

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.08) {
        pl.yaw = Math.atan2(mx, mz);
        const accel = pl.dashTime > 0 ? 18 : 13;
        pl.vx += mx * accel * dt;
        pl.vz += mz * accel * dt;
      }

      // Dash com cooldown autoritativo no Host
      if (inp?.actionA && pl.dashCd <= 0) {
        pl.dashCd = 1.6;
        pl.dashTime = 0.24;
        const dirX = Math.hypot(mx, mz) > 0.1 ? mx : Math.sin(pl.yaw);
        const dirZ = Math.hypot(mx, mz) > 0.1 ? mz : Math.cos(pl.yaw);
        const norm = Math.max(0.01, Math.hypot(dirX, dirZ));
        pl.vx += (dirX / norm) * 9.5;
        pl.vz += (dirZ / norm) * 9.5;
      }

      // Friccao
      const drag = Math.pow(0.08, dt);
      pl.vx *= drag;
      pl.vz *= drag;
      pl.x += pl.vx * dt;
      pl.z += pl.vz * dt;
    }

    // Colisao e empurrao entre jogadores
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (!a.alive || !b.alive) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minDist = 0.92;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          a.x -= nx * overlap * 0.5;
          a.z -= nz * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.z += nz * overlap * 0.5;

          const forceFromA = a.dashTime > 0 ? 11.5 : 4.2;
          const forceFromB = b.dashTime > 0 ? 11.5 : 4.2;
          b.vx += nx * forceFromA;
          b.vz += nz * forceFromA;
          a.vx -= nx * forceFromB;
          a.vz -= nz * forceFromB;

          if (a.dashTime > 0) b.lastHitBy = a.id;
          if (b.dashTime > 0) a.lastHitBy = b.id;
        }
      }
    }

    // Checa quedas da plataforma
    for (const pl of list) {
      if (pl.alive && Math.hypot(pl.x, pl.z) > snap.radius + 0.15) {
        pl.alive = false;
        if (pl.lastHitBy && snap.players[pl.lastHitBy]) {
          snap.players[pl.lastHitBy].score += 60;
        }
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
      if (aliveList.length === 1 && list.length > 1) {
        aliveList[0].score += 80;
      }
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, hud.eliminated)}
      isSpectator={isSpectator}
      pcHint="WASD/Setas: Mover • Espaço: Dash/Empurrar"
      actionALabel="Dash"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 9.2, 8.8], fov: 44 }}>
        <SumoScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
