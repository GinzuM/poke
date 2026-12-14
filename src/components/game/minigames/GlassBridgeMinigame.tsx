'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const PAIRS = 8;
const PAIR_STEP = 2.6;
const START_Z = 4.0;
const FINISH_Z = START_Z - (PAIRS + 1) * PAIR_STEP;

interface GlassPlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  respawnWait: number;
  finished: boolean;
  finishOrder: number;
  score: number;
}

interface GlassSnap {
  timeLeft: number;
  // 0 = desconhecido, 1 = seguro revelado, 2 = quebrado
  // HARDENING: nunca envia qual e seguro antes de pisar!
  panels: number[][]; // PAIRS x 2
  players: Record<string, GlassPlayer>;
}

function BridgeCam({ z }: { z: number }) {
  const { camera } = useThree();
  useFrame((_, dt) => {
    camera.position.lerp(new THREE.Vector3(0, 6.2, z + 8.0), Math.min(1, dt * 5.5));
    camera.lookAt(0, 0.2, z - 4.5);
  });
  return null;
}

function GlassScene({
  snapRef,
  participants,
  currentUserId,
  onTick,
}: {
  snapRef: React.MutableRefObject<GlassSnap>;
  participants: MinigameProps['participants'];
  currentUserId: string;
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
  const myPl = snap.players[currentUserId] || Object.values(snap.players)[0];

  return (
    <>
      <BridgeCam z={myPl ? myPl.z : START_Z} />
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#a5f3fc', '#141428', 0.45]} />
      <directionalLight position={[5, 11, 6]} intensity={1.0} />

      {/* Plataforma Largada */}
      <mesh position={[0, -0.25, START_Z + 1.1]}>
        <boxGeometry args={[6.4, 0.5, 3.6]} />
        <meshStandardMaterial color="#1f1c3a" />
      </mesh>

      {/* Plataforma Chegada */}
      <mesh position={[0, -0.25, FINISH_Z - 1.1]}>
        <boxGeometry args={[6.4, 0.5, 3.6]} />
        <meshStandardMaterial color="#065f46" />
      </mesh>

      {/* Trilhos laterais da ponte */}
      {[-2.5, 2.5].map((rx, i) => (
        <mesh key={i} position={[rx, -0.1, (START_Z + FINISH_Z) / 2]}>
          <boxGeometry args={[0.16, 0.16, START_Z - FINISH_Z]} />
          <meshBasicMaterial color="#6366f1" />
        </mesh>
      ))}

      {/* 8 pares de paineis de vidro */}
      {snap.panels.map((pair, rIdx) => {
        const z = START_Z - (rIdx + 1) * PAIR_STEP;
        return pair.map((stateVal, side) => {
          if (stateVal === 2) return null; // Quebrado!
          const x = side === 0 ? -1.25 : 1.25;
          const color = stateVal === 1 ? '#10b981' : '#38bdf8';
          return (
            <mesh key={`${rIdx}_${side}`} position={[x, -0.08, z]}>
              <boxGeometry args={[2.0, 0.14, 1.9]} />
              <meshStandardMaterial
                color={color}
                transparent
                opacity={stateVal === 1 ? 0.85 : 0.45}
                roughness={0.15}
              />
            </mesh>
          );
        });
      })}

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

export function GlassBridgeMinigame({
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

  // HARDENING: lado seguro de cada par fica somente na memoria do Host!
  const secretSafeSidesRef = useRef<number[]>(
    Array.from({ length: PAIRS }, () => (Math.random() < 0.5 ? 0 : 1))
  );

  const initPlayers = useMemo(() => {
    const map: Record<string, GlassPlayer> = {};
    active.forEach((p, idx) => {
      const spread = active.length > 1 ? (idx - (active.length - 1) / 2) * 1.0 : 0;
      map[p.user_id] = {
        id: p.user_id,
        x: spread,
        y: 0.02,
        z: START_Z + 1.0,
        vy: 0,
        yaw: Math.PI,
        respawnWait: 0,
        finished: false,
        finishOrder: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<GlassSnap>({
    timeLeft: durationSec,
    panels: Array.from({ length: PAIRS }, () => [0, 0]),
    players: initPlayers,
  });

  const [hud, setHud] = useState<{ timeLeft: number; scores: Record<string, number> }>({
    timeLeft: durationSec,
    scores: {},
  });

  const finishCount = useRef(0);
  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as GlassSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
        });
        setHud({ timeLeft: snapRef.current.timeLeft, scores: sc });
      }
    },
  });

  function checkGround(snap: GlassSnap, x: number, z: number): boolean {
    if (z >= START_Z - 0.7 && z <= START_Z + 2.9 && Math.abs(x) <= 3.1) return true;
    if (z <= FINISH_Z + 0.7 && z >= FINISH_Z - 2.9 && Math.abs(x) <= 3.1) return true;

    for (let r = 0; r < PAIRS; r++) {
      const pz = START_Z - (r + 1) * PAIR_STEP;
      if (Math.abs(z - pz) <= 1.0) {
        const side = x < 0 ? 0 : 1;
        const px = side === 0 ? -1.25 : 1.25;
        if (Math.abs(x - px) <= 1.05) {
          const safeSide = secretSafeSidesRef.current[r];
          if (side === safeSide) {
            snap.panels[r][side] = 1; // Revela como seguro
            return true;
          } else {
            snap.panels[r][side] = 2; // Quebra o vidro!
            return false;
          }
        }
      }
    }
    return false;
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (pl.finished) continue;

      if (pl.respawnWait > 0) {
        pl.respawnWait -= dt;
        pl.y = Math.max(-6, pl.y - 14 * dt);
        if (pl.respawnWait <= 0) {
          pl.x = 0;
          pl.y = 0.05;
          pl.z = START_Z + 1.0;
          pl.vy = 0;
        }
        continue;
      }

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x = Math.max(-3.0, Math.min(3.0, pl.x + mx * 4.4 * dt));
        pl.z = Math.max(FINISH_Z - 2.2, Math.min(START_Z + 2.4, pl.z + mz * 4.6 * dt));
        pl.yaw = Math.atan2(mx, mz);
      }

      if (inp?.actionA && pl.y <= 0.04 && pl.vy === 0) {
        pl.vy = 6.9;
      }

      pl.vy -= 18.5 * dt;
      pl.y += pl.vy * dt;

      if (pl.y <= 0.02 && pl.y > -0.5 && pl.vy <= 0) {
        if (checkGround(snap, pl.x, pl.z)) {
          pl.y = 0.02;
          pl.vy = 0;
        }
      }

      if (pl.y < -2.4) {
        pl.respawnWait = 1.1;
      }

      const pct = Math.max(0, Math.min(100, ((START_Z - pl.z) / (START_Z - FINISH_Z)) * 100));
      pl.score = Math.max(pl.score, pct);

      if (pl.z <= FINISH_Z + 0.4) {
        pl.finished = true;
        finishCount.current += 1;
        pl.finishOrder = finishCount.current;
        pl.score = 130 + Math.max(0, (7 - pl.finishOrder) * 25) + Math.round(snap.timeLeft * 2);
      }
    }

    const allDone = list.length > 0 && list.every((p) => p.finished);
    const shouldEnd = snap.timeLeft <= 0 || allDone;

    const now = performance.now();
    if (now - lastBcast.current >= 60 || shouldEnd) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      list.forEach((pl) => {
        sc[pl.id] = Math.round(pl.score);
      });
      setHud({ timeLeft: snap.timeLeft, scores: sc });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores)}
      isSpectator={isSpectator}
      pcHint="WASD/Setas: Mover • Espaço: Pular entre os vidros"
      actionALabel="Pular"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 6.2, START_Z + 8.0], fov: 46 }}>
        <GlassScene
          snapRef={snapRef}
          participants={participants}
          currentUserId={currentUserId}
          onTick={onTick}
        />
      </Canvas>
    </GameHudShell>
  );
}
