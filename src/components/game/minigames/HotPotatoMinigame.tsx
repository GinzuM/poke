'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

interface PotatoPlayer {
  id: string;
  x: number;
  z: number;
  yaw: number;
  alive: boolean;
  dashCd: number;
  dashTime: number;
  score: number;
}

interface PotatoSnap {
  timeLeft: number;
  holderId: string | null;
  fuseLeft: number;
  transferLock: number;
  players: Record<string, PotatoPlayer>;
}

const ARENA_R = 6.0;
const PILLARS = [
  { x: -2.4, z: -2.0 },
  { x: 2.4, z: -2.0 },
  { x: -2.4, z: 2.0 },
  { x: 2.4, z: 2.0 },
];

function HotPotatoScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<PotatoSnap>;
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
  const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.22;

  return (
    <>
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#fed7aa', '#141428', 0.45]} />
      <directionalLight position={[5, 10, 6]} intensity={1.0} />

      {/* Arena */}
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[ARENA_R, ARENA_R, 0.5, 42]} />
        <meshStandardMaterial color="#1e1b33" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[ARENA_R, 0.14, 10, 48]} />
        <meshBasicMaterial color="#f59e0b" />
      </mesh>

      {/* Pilares para drible */}
      {PILLARS.map((pil, i) => (
        <mesh key={i} position={[pil.x, 0.7, pil.z]}>
          <cylinderGeometry args={[0.55, 0.55, 1.4, 16]} />
          <meshStandardMaterial color="#312e81" />
        </mesh>
      ))}

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl || !pl.alive) return null;
        const hasBomb = snap.holderId === p.user_id;
        return (
          <group key={p.user_id} position={[pl.x, 0, pl.z]}>
            {hasBomb && (
              <>
                {/* Bomba pulsante acima da cabeca */}
                <mesh position={[0, 1.85, 0]} scale={[pulse, pulse, pulse]}>
                  <sphereGeometry args={[0.32, 16, 16]} />
                  <meshBasicMaterial color={snap.fuseLeft < 2.5 ? '#ef4444' : '#f97316'} />
                </mesh>
                <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.5, 0.72, 24]} />
                  <meshBasicMaterial color="#ef4444" />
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

export function HotPotatoMinigame({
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

  const init = useMemo(() => {
    const map: Record<string, PotatoPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 3.8,
        z: Math.sin(ang) * 3.8,
        yaw: 0,
        alive: true,
        dashCd: 0,
        dashTime: 0,
        score: 0,
      };
    });
    const holder = active.length > 0 ? active[Math.floor(Math.random() * active.length)].user_id : null;
    return { map, holder };
  }, [active]);

  const snapRef = useRef<PotatoSnap>({
    timeLeft: durationSec,
    holderId: init.holder,
    fuseLeft: 9.0,
    transferLock: 0,
    players: init.map,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    fuseLeft: number;
    holderId: string | null;
    scores: Record<string, number>;
    eliminated: Record<string, boolean>;
  }>({
    timeLeft: durationSec,
    fuseLeft: 9,
    holderId: init.holder,
    scores: {},
    eliminated: {},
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
        snapRef.current = pkt.payload as PotatoSnap;
        const sc: Record<string, number> = {};
        const el: Record<string, boolean> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
          el[pl.id] = !pl.alive;
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          fuseLeft: snapRef.current.fuseLeft,
          holderId: snapRef.current.holderId,
          scores: sc,
          eliminated: el,
        });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.transferLock = Math.max(0, snap.transferLock - dt);
    snap.fuseLeft = Math.max(0, snap.fuseLeft - dt);

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (!pl.alive) continue;
      pl.score += dt * (snap.holderId === pl.id ? 2 : 10);
      pl.dashCd = Math.max(0, pl.dashCd - dt);
      pl.dashTime = Math.max(0, pl.dashTime - dt);

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (inp?.actionA && pl.dashCd <= 0) {
        pl.dashCd = 2.4;
        pl.dashTime = 0.35;
      }

      // Portador da bomba ganha +25% velocidade
      const baseSpeed = snap.holderId === pl.id ? 5.9 : 4.7;
      const speed = pl.dashTime > 0 ? baseSpeed * 1.6 : baseSpeed;

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * speed * dt;
        pl.z += mz * speed * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      // Colisao com pilares
      for (const pil of PILLARS) {
        const dx = pl.x - pil.x;
        const dz = pl.z - pil.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.98 && d > 0.001) {
          pl.x = pil.x + (dx / d) * 0.98;
          pl.z = pil.z + (dz / d) * 0.98;
        }
      }

      // Limite circular da arena
      const r = Math.hypot(pl.x, pl.z);
      if (r > ARENA_R - 0.55) {
        pl.x = (pl.x / r) * (ARENA_R - 0.55);
        pl.z = (pl.z / r) * (ARENA_R - 0.55);
      }
    }

    // Transferencia da bomba ao encostar
    if (snap.holderId && snap.transferLock <= 0) {
      const holder = snap.players[snap.holderId];
      if (holder && holder.alive) {
        for (const other of list) {
          if (other.id === holder.id || !other.alive) continue;
          if (Math.hypot(other.x - holder.x, other.z - holder.z) < 0.95) {
            snap.holderId = other.id;
            snap.transferLock = 0.85;
            break;
          }
        }
      }
    }

    // Explosao
    if (snap.fuseLeft <= 0 && snap.holderId) {
      const victim = snap.players[snap.holderId];
      if (victim) victim.alive = false;
      const survivors = list.filter((p) => p.alive);
      if (survivors.length > 1) {
        snap.holderId = survivors[Math.floor(Math.random() * survivors.length)].id;
        snap.fuseLeft = 8.0;
        snap.transferLock = 1.0;
      } else {
        snap.holderId = null;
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
      setHud({
        timeLeft: snap.timeLeft,
        fuseLeft: snap.fuseLeft,
        holderId: snap.holderId,
        scores: sc,
        eliminated: el,
      });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      if (aliveList.length === 1 && list.length > 1) aliveList[0].score += 90;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  const holderName = participants.find((p) => p.user_id === hud.holderId)?.profile?.username;

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, hud.eliminated, undefined, hud.holderId)}
      isSpectator={isSpectator}
      bannerText={
        holderName ? `Bomba com ${holderName} • ${hud.fuseLeft.toFixed(1)}s` : 'BOOM!'
      }
      bannerTone={hud.fuseLeft < 3 ? 'red' : 'amber'}
      pcHint="WASD/Setas: Correr • Espaço: Sprint"
      actionALabel="Sprint"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 10.5, 9.5], fov: 44 }}>
        <HotPotatoScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
