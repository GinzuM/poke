'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const START_Z = 14;
const FINISH_Z = -26;

const HURDLES = [-1, -11, -20];
const BOOST_PADS = [
  { x: -1.8, z: 7 },
  { x: 1.8, z: -5 },
  { x: 0, z: -15 },
];
const MOVERS = [
  { z: 3, speed: 2.3, phase: 0 },
  { z: -7, speed: 2.8, phase: 1.8 },
  { z: -16, speed: 3.1, phase: 3.1 },
  { z: -22, speed: 3.4, phase: 0.7 },
];

interface RacePlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  dashCd: number;
  dashTime: number;
  boostTime: number;
  finished: boolean;
  finishRank: number;
  score: number;
}

interface RaceSnap {
  timeLeft: number;
  elapsed: number;
  players: Record<string, RacePlayer>;
}

function FollowCam({ targetZ }: { targetZ: number }) {
  const { camera } = useThree();
  useFrame((_, dt) => {
    const desired = new THREE.Vector3(0, 6.2, targetZ + 8.5);
    camera.position.lerp(desired, Math.min(1, dt * 6));
    camera.lookAt(0, 0.8, targetZ - 3.5);
  });
  return null;
}

function RaceScene({
  snapRef,
  participants,
  currentUserId,
  onTick,
}: {
  snapRef: React.MutableRefObject<RaceSnap>;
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
  const camZ = myPl ? myPl.z : START_Z;

  return (
    <>
      <FollowCam targetZ={camZ} />
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#a5f3fc', '#141428', 0.45]} />
      <directionalLight position={[6, 12, 10]} intensity={1.0} />

      {/* Pista */}
      <mesh position={[0, -0.25, (START_Z + FINISH_Z) / 2]}>
        <boxGeometry args={[8.4, 0.5, START_Z - FINISH_Z + 6]} />
        <meshStandardMaterial color="#181630" roughness={0.65} />
      </mesh>

      {/* Linha de chegada */}
      <mesh position={[0, 0.03, FINISH_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.2, 1.0]} />
        <meshBasicMaterial color="#10b981" />
      </mesh>

      {/* Pads de turbo */}
      {BOOST_PADS.map((b, i) => (
        <mesh key={i} position={[b.x, 0.03, b.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.6, 2.0]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>
      ))}

      {/* Barreiras para pular */}
      {HURDLES.map((hz, i) => (
        <mesh key={i} position={[0, 0.32, hz]}>
          <boxGeometry args={[8.0, 0.56, 0.42]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>
      ))}

      {/* Blocos moveis */}
      {MOVERS.map((m, i) => {
        const mx = Math.sin(snap.elapsed * m.speed + m.phase) * 2.8;
        return (
          <mesh key={i} position={[mx, 0.75, m.z]}>
            <boxGeometry args={[2.2, 1.5, 0.8]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        );
      })}

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl) return null;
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

export function ObstacleRaceMinigame({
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
    const map: Record<string, RacePlayer> = {};
    active.forEach((p, idx) => {
      const spread = active.length > 1 ? (idx - (active.length - 1) / 2) * 1.25 : 0;
      map[p.user_id] = {
        id: p.user_id,
        x: spread,
        y: 0.02,
        z: START_Z,
        vy: 0,
        yaw: Math.PI,
        dashCd: 0,
        dashTime: 0,
        boostTime: 0,
        finished: false,
        finishRank: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<RaceSnap>({
    timeLeft: durationSec,
    elapsed: 0,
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
        snapRef.current = pkt.payload as RaceSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
        });
        setHud({ timeLeft: snapRef.current.timeLeft, scores: sc });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.elapsed += dt;

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (pl.finished) continue;
      pl.dashCd = Math.max(0, pl.dashCd - dt);
      pl.dashTime = Math.max(0, pl.dashTime - dt);
      pl.boostTime = Math.max(0, pl.boostTime - dt);

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (inp?.actionA && pl.y <= 0.04) {
        pl.vy = 7.2;
      }
      if (inp?.actionB && pl.dashCd <= 0) {
        pl.dashCd = 2.6;
        pl.dashTime = 0.3;
      }

      const speed = 5.0 * (pl.dashTime > 0 ? 1.55 : 1) * (pl.boostTime > 0 ? 1.45 : 1);
      if (Math.hypot(mx, mz) > 0.08) {
        pl.x = Math.max(-3.8, Math.min(3.8, pl.x + mx * speed * dt));
        pl.z = Math.max(FINISH_Z - 1, Math.min(START_Z + 1, pl.z + mz * speed * dt));
        pl.yaw = Math.atan2(mx, mz);
      }

      pl.vy -= 19 * dt;
      pl.y = Math.max(0.02, pl.y + pl.vy * dt);
      if (pl.y <= 0.02) pl.vy = 0;

      // Boost pads
      for (const bp of BOOST_PADS) {
        if (Math.abs(pl.x - bp.x) < 1.0 && Math.abs(pl.z - bp.z) < 1.1 && pl.y < 0.3) {
          pl.boostTime = 1.0;
        }
      }

      // Barreiras (se nao pulou, empurra de volta)
      for (const hz of HURDLES) {
        if (Math.abs(pl.z - hz) < 0.45 && pl.y < 0.52) {
          pl.z = hz + 0.65;
        }
      }

      // Blocos moveis (empurram 2.8 unidades pra tras)
      for (const m of MOVERS) {
        const bx = Math.sin(snap.elapsed * m.speed + m.phase) * 2.8;
        if (Math.abs(pl.x - bx) < 1.35 && Math.abs(pl.z - m.z) < 0.65 && pl.y < 1.4) {
          pl.z = Math.min(START_Z, pl.z + 2.6);
        }
      }

      const pct = Math.max(0, Math.min(100, ((START_Z - pl.z) / (START_Z - FINISH_Z)) * 100));
      pl.score = Math.max(pl.score, pct);

      if (pl.z <= FINISH_Z) {
        pl.finished = true;
        finishCount.current += 1;
        pl.finishRank = finishCount.current;
        pl.score = 130 + Math.max(0, (7 - pl.finishRank) * 25) + Math.round(snap.timeLeft * 2);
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
      pcHint="WASD/Setas: Correr • Espaço: Pular • Shift/E: Dash"
      actionALabel="Pular"
      showActionB
      actionBLabel="Dash"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 6.2, START_Z + 8.5], fov: 46 }}>
        <RaceScene
          snapRef={snapRef}
          participants={participants}
          currentUserId={currentUserId}
          onTick={onTick}
        />
      </Canvas>
    </GameHudShell>
  );
}
