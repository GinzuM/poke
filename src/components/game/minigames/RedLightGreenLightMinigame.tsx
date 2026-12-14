'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const START_Z = 9.0;
const FINISH_Z = -8.5;

interface RlPlayer {
  id: string;
  x: number;
  z: number;
  yaw: number;
  finished: boolean;
  finishOrder: number;
  caughtFlash: number;
  score: number;
}

interface RlSnap {
  timeLeft: number;
  light: 'green' | 'yellow' | 'red';
  lightTimer: number;
  players: Record<string, RlPlayer>;
}

function RedLightScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<RlSnap>;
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
  const totemYaw = snap.light === 'red' ? 0 : Math.PI;
  const lightColor =
    snap.light === 'green' ? '#10b981' : snap.light === 'yellow' ? '#f59e0b' : '#ef4444';

  return (
    <>
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#c4b5fd', '#141428', 0.45]} />
      <directionalLight position={[4, 12, 8]} intensity={1.0} />

      {/* Pista */}
      <mesh position={[0, -0.2, 0.2]}>
        <boxGeometry args={[9.2, 0.4, 21]} />
        <meshStandardMaterial color="#1a1830" roughness={0.7} />
      </mesh>

      {/* Linha de chegada */}
      <mesh position={[0, 0.02, FINISH_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9.0, 0.7]} />
        <meshBasicMaterial color="#10b981" />
      </mesh>

      {/* Linha de largada */}
      <mesh position={[0, 0.02, START_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9.0, 0.35]} />
        <meshBasicMaterial color="#6366f1" />
      </mesh>

      {/* Totem Gigante no fundo */}
      <group position={[0, 0.1, FINISH_Z - 1.9]} rotation={[0, totemYaw, 0]}>
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[0.9, 1.15, 2.8, 16]} />
          <meshStandardMaterial color="#272448" />
        </mesh>
        <mesh position={[0, 3.25, 0]}>
          <sphereGeometry args={[0.95, 20, 20]} />
          <meshStandardMaterial color="#f5cba7" />
        </mesh>
        {/* Olhos luminosos */}
        <mesh position={[-0.32, 3.35, 0.85]}>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshBasicMaterial color={lightColor} />
        </mesh>
        <mesh position={[0.32, 3.35, 0.85]}>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshBasicMaterial color={lightColor} />
        </mesh>
        {/* Semaforo acima do totem */}
        <mesh position={[0, 4.6, 0]}>
          <sphereGeometry args={[0.42, 16, 16]} />
          <meshBasicMaterial color={lightColor} />
        </mesh>
      </group>

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl) return null;
        return (
          <group key={p.user_id} position={[pl.x, 0.02, pl.z]}>
            {pl.caughtFlash > 0 && (
              <mesh position={[0, 1.6, 0]}>
                <sphereGeometry args={[0.3, 12, 12]} />
                <meshBasicMaterial color="#ef4444" />
              </mesh>
            )}
            <ChibiAvatar3D
              config={p.profile?.avatar_config}
              position={[0, 0, 0]}
              aimYaw={pl.yaw}
              scale={0.7}
            />
          </group>
        );
      })}
    </>
  );
}

export function RedLightGreenLightMinigame({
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
    const map: Record<string, RlPlayer> = {};
    active.forEach((p, idx) => {
      const spread = active.length > 1 ? (idx - (active.length - 1) / 2) * 1.45 : 0;
      map[p.user_id] = {
        id: p.user_id,
        x: spread,
        z: START_Z,
        yaw: Math.PI,
        finished: false,
        finishOrder: 0,
        caughtFlash: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<RlSnap>({
    timeLeft: durationSec,
    light: 'green',
    lightTimer: 2.8,
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    light: 'green' | 'yellow' | 'red';
    scores: Record<string, number>;
  }>({ timeLeft: durationSec, light: 'green', scores: {} });

  const finishCounter = useRef(0);
  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as RlSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          light: snapRef.current.light,
          scores: sc,
        });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.lightTimer -= dt;

    if (snap.lightTimer <= 0) {
      if (snap.light === 'green') {
        snap.light = 'yellow';
        snap.lightTimer = 0.65;
      } else if (snap.light === 'yellow') {
        snap.light = 'red';
        snap.lightTimer = 1.6 + Math.random() * 1.4;
      } else {
        snap.light = 'green';
        snap.lightTimer = 1.9 + Math.random() * 1.6;
      }
    }

    const list = Object.values(snap.players);

    for (const pl of list) {
      pl.caughtFlash = Math.max(0, pl.caughtFlash - dt);
      if (pl.finished) continue;

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);
      const moving = Math.hypot(mx, mz) > 0.14;

      if (moving) {
        if (snap.light === 'red') {
          // Mexeu no vermelho -> volta pro inicio!
          pl.z = START_Z;
          pl.caughtFlash = 0.7;
        } else {
          pl.x = Math.max(-4.1, Math.min(4.1, pl.x + mx * 3.8 * dt));
          pl.z = Math.max(FINISH_Z - 0.5, Math.min(START_Z + 0.5, pl.z + mz * 4.2 * dt));
          pl.yaw = Math.atan2(mx, mz);
        }
      }

      const progressPct = Math.max(
        0,
        Math.min(100, ((START_Z - pl.z) / (START_Z - FINISH_Z)) * 100)
      );
      pl.score = Math.max(pl.score, progressPct);

      if (pl.z <= FINISH_Z) {
        pl.finished = true;
        finishCounter.current += 1;
        pl.finishOrder = finishCounter.current;
        pl.score = 120 + Math.max(0, (7 - pl.finishOrder) * 25) + Math.round(snap.timeLeft * 2);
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
      setHud({ timeLeft: snap.timeLeft, light: snap.light, scores: sc });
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
      bannerText={
        hud.light === 'green'
          ? 'SINAL VERDE — CORRA!'
          : hud.light === 'yellow'
          ? 'ATENÇÃO...'
          : 'SINAL VERMELHO — CONGELE!'
      }
      bannerTone={
        hud.light === 'green' ? 'emerald' : hud.light === 'yellow' ? 'amber' : 'red'
      }
      pcHint="WASD/Setas: Avançar (Pare quando ficar vermelho!)"
      showActionA={false}
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 9.5, 14.5], fov: 44 }}>
        <RedLightScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
