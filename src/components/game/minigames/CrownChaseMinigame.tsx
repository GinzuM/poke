'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

interface CrownPlayer {
  id: string;
  x: number;
  z: number;
  yaw: number;
  dashCd: number;
  dashTime: number;
  score: number;
}

interface CrownSnap {
  timeLeft: number;
  holderId: string | null;
  crownX: number;
  crownZ: number;
  stealLock: number;
  players: Record<string, CrownPlayer>;
}

const ARENA_HALF = 5.6;
const OBSTACLES = [
  { x: -2.6, z: -2.2, r: 0.7 },
  { x: 2.6, z: -2.2, r: 0.7 },
  { x: -2.6, z: 2.2, r: 0.7 },
  { x: 2.6, z: 2.2, r: 0.7 },
];

function CrownScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<CrownSnap>;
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
  const rot = performance.now() * 0.003;

  return (
    <>
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#fef08a', '#141428', 0.45]} />
      <directionalLight position={[5, 11, 6]} intensity={1.0} />

      {/* Arena quadrada neon */}
      <mesh position={[0, -0.2, 0]}>
        <boxGeometry args={[ARENA_HALF * 2 + 0.6, 0.4, ARENA_HALF * 2 + 0.6]} />
        <meshStandardMaterial color="#181630" roughness={0.65} />
      </mesh>
      <gridHelper args={[ARENA_HALF * 2, 12, '#4c1d95', '#231f42']} position={[0, 0.02, 0]} />

      {OBSTACLES.map((o, idx) => (
        <mesh key={idx} position={[o.x, 0.55, o.z]}>
          <cylinderGeometry args={[o.r, o.r, 1.1, 16]} />
          <meshStandardMaterial color="#312e81" />
        </mesh>
      ))}

      {/* Coroa solta no chao */}
      {!snap.holderId && (
        <group position={[snap.crownX, 0.65 + Math.sin(rot * 2) * 0.14, snap.crownZ]} rotation={[0, rot, 0]}>
          <mesh>
            <cylinderGeometry args={[0.38, 0.28, 0.34, 6]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        </group>
      )}

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl) return null;
        const isKing = snap.holderId === p.user_id;
        return (
          <group key={p.user_id} position={[pl.x, 0, pl.z]}>
            {isKing && (
              <>
                <mesh position={[0, 1.85, 0]} rotation={[0, rot, 0]}>
                  <cylinderGeometry args={[0.34, 0.24, 0.28, 6]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
                <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.5, 0.72, 24]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
              </>
            )}
            <ChibiAvatar3D
              config={p.profile?.avatar_config}
              position={[0, 0.04, 0]}
              aimYaw={pl.yaw}
              scale={0.72}
            />
          </group>
        );
      })}
    </>
  );
}

export function CrownChaseMinigame({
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
    const map: Record<string, CrownPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 4.2,
        z: Math.sin(ang) * 4.2,
        yaw: 0,
        dashCd: 0,
        dashTime: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<CrownSnap>({
    timeLeft: durationSec,
    holderId: null,
    crownX: 0,
    crownZ: 0,
    stealLock: 0,
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    holderId: string | null;
    scores: Record<string, number>;
  }>({ timeLeft: durationSec, holderId: null, scores: {} });

  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const { isHost, transportRef, inputsRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        snapRef.current = pkt.payload as CrownSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          holderId: snapRef.current.holderId,
          scores: sc,
        });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.stealLock = Math.max(0, snap.stealLock - dt);

    const list = Object.values(snap.players);

    for (const pl of list) {
      pl.dashCd = Math.max(0, pl.dashCd - dt);
      pl.dashTime = Math.max(0, pl.dashTime - dt);

      if (snap.holderId === pl.id) {
        pl.score += dt * 12;
      }

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (inp?.actionA && pl.dashCd <= 0) {
        pl.dashCd = 2.0;
        pl.dashTime = 0.28;
      }

      // Quem segura a coroa fica levemente mais lento (equilibra perseguicao)
      const baseSpeed = snap.holderId === pl.id ? 4.45 : 4.9;
      const speed = pl.dashTime > 0 ? baseSpeed * 1.75 : baseSpeed;

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * speed * dt;
        pl.z += mz * speed * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      for (const o of OBSTACLES) {
        const dx = pl.x - o.x;
        const dz = pl.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d < o.r + 0.42 && d > 0.001) {
          pl.x = o.x + (dx / d) * (o.r + 0.42);
          pl.z = o.z + (dz / d) * (o.r + 0.42);
        }
      }

      pl.x = Math.max(-ARENA_HALF + 0.45, Math.min(ARENA_HALF - 0.45, pl.x));
      pl.z = Math.max(-ARENA_HALF + 0.45, Math.min(ARENA_HALF - 0.45, pl.z));

      // Pegar coroa solta
      if (!snap.holderId && Math.hypot(pl.x - snap.crownX, pl.z - snap.crownZ) < 0.95) {
        snap.holderId = pl.id;
        snap.stealLock = 0.9;
        pl.score += 15;
      }
    }

    // Roubar coroa encostando/dando dash
    if (snap.holderId && snap.stealLock <= 0) {
      const holder = snap.players[snap.holderId];
      if (holder) {
        for (const other of list) {
          if (other.id === holder.id) continue;
          const reach = other.dashTime > 0 ? 1.15 : 0.88;
          if (Math.hypot(other.x - holder.x, other.z - holder.z) < reach) {
            snap.holderId = other.id;
            snap.stealLock = 1.05;
            other.score += 15;
            break;
          }
        }
      }
    }

    const now = performance.now();
    if (now - lastBcast.current >= 60 || snap.timeLeft <= 0) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      list.forEach((pl) => {
        sc[pl.id] = Math.round(pl.score);
      });
      setHud({ timeLeft: snap.timeLeft, holderId: snap.holderId, scores: sc });
    }

    if (snap.timeLeft <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  const kingName = participants.find((p) => p.user_id === hud.holderId)?.profile?.username;

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, undefined, undefined, hud.holderId)}
      isSpectator={isSpectator}
      bannerText={kingName ? `Coroa com ${kingName}` : 'Pegue a Coroa no Centro!'}
      bannerTone="amber"
      pcHint="WASD/Setas: Correr • Espaço: Dash para roubar"
      actionALabel="Dash"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 10.6, 9.6], fov: 44 }}>
        <CrownScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
