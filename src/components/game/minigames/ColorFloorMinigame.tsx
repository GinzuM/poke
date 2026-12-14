'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';

const PALETTE = [
  { name: 'VERMELHO', hex: '#ef4444', tone: 'red' as const },
  { name: 'AZUL', hex: '#3b82f6', tone: 'sky' as const },
  { name: 'VERDE', hex: '#10b981', tone: 'emerald' as const },
  { name: 'AMARELO', hex: '#f59e0b', tone: 'amber' as const },
];

const GRID = 4;
const TILE = 2.15;
const HALF = ((GRID - 1) * TILE) / 2;

interface ColorPlayer {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  alive: boolean;
  pushCd: number;
  score: number;
}

interface ColorSnap {
  timeLeft: number;
  board: number[]; // 16 indices em 0..3
  targetColor: number;
  phase: 'choose' | 'drop';
  phaseTimer: number;
  wave: number;
  players: Record<string, ColorPlayer>;
}

function makeBoard(): number[] {
  const arr = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function ColorFloorScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<ColorSnap>;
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
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#ffffff', '#141428', 0.45]} />
      <directionalLight position={[4, 11, 6]} intensity={1.0} />

      {/* Telao gigante ao fundo exibindo a cor alvo */}
      <group position={[0, 3.2, -5.8]}>
        <mesh>
          <boxGeometry args={[5.4, 2.2, 0.25]} />
          <meshStandardMaterial color="#121222" />
        </mesh>
        <mesh position={[0, 0, 0.14]}>
          <planeGeometry args={[4.9, 1.7]} />
          <meshBasicMaterial color={PALETTE[snap.targetColor].hex} />
        </mesh>
      </group>

      {/* Grade 4x4 */}
      {snap.board.map((colorIdx, idx) => {
        const isSafe = colorIdx === snap.targetColor;
        const dropped = snap.phase === 'drop' && !isSafe;
        if (dropped) return null;
        const r = Math.floor(idx / GRID);
        const c = idx % GRID;
        const x = c * TILE - HALF;
        const z = r * TILE - HALF;
        return (
          <mesh key={idx} position={[x, -0.15, z]}>
            <boxGeometry args={[TILE - 0.12, 0.3, TILE - 0.12]} />
            <meshStandardMaterial color={PALETTE[colorIdx].hex} roughness={0.4} />
          </mesh>
        );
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
            scale={0.7}
          />
        );
      })}
    </>
  );
}

export function ColorFloorMinigame({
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
    const map: Record<string, ColorPlayer> = {};
    active.forEach((p, idx) => {
      const ang = (idx / Math.max(1, active.length)) * Math.PI * 2;
      map[p.user_id] = {
        id: p.user_id,
        x: Math.cos(ang) * 2.0,
        y: 0.02,
        z: Math.sin(ang) * 2.0,
        vx: 0,
        vz: 0,
        yaw: 0,
        alive: true,
        pushCd: 0,
        score: 0,
      };
    });
    return map;
  }, [active]);

  const snapRef = useRef<ColorSnap>({
    timeLeft: durationSec,
    board: makeBoard(),
    targetColor: Math.floor(Math.random() * 4),
    phase: 'choose',
    phaseTimer: 3.4,
    wave: 1,
    players: initPlayers,
  });

  const [hud, setHud] = useState<{
    timeLeft: number;
    targetColor: number;
    phase: 'choose' | 'drop';
    phaseTimer: number;
    scores: Record<string, number>;
    eliminated: Record<string, boolean>;
  }>({
    timeLeft: durationSec,
    targetColor: snapRef.current.targetColor,
    phase: 'choose',
    phaseTimer: 3.4,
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
        snapRef.current = pkt.payload as ColorSnap;
        const sc: Record<string, number> = {};
        const el: Record<string, boolean> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = Math.round(pl.score);
          el[pl.id] = !pl.alive;
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          targetColor: snapRef.current.targetColor,
          phase: snapRef.current.phase,
          phaseTimer: snapRef.current.phaseTimer,
          scores: sc,
          eliminated: el,
        });
      }
    },
  });

  function getCellColor(x: number, z: number, board: number[]): number {
    const c = Math.round((x + HALF) / TILE);
    const r = Math.round((z + HALF) / TILE);
    if (c < 0 || c >= GRID || r < 0 || r >= GRID) return -1;
    const tx = c * TILE - HALF;
    const tz = r * TILE - HALF;
    if (Math.abs(x - tx) > TILE * 0.52 || Math.abs(z - tz) > TILE * 0.52) return -1;
    return board[r * GRID + c];
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);
    snap.phaseTimer -= dt;

    const list = Object.values(snap.players);

    if (snap.phaseTimer <= 0) {
      if (snap.phase === 'choose') {
        snap.phase = 'drop';
        snap.phaseTimer = 1.8;
        for (const pl of list) {
          if (!pl.alive) continue;
          const col = getCellColor(pl.x, pl.z, snap.board);
          if (col !== snap.targetColor) {
            pl.alive = false;
          } else {
            pl.score += 35;
          }
        }
      } else {
        snap.phase = 'choose';
        snap.wave += 1;
        snap.board = makeBoard();
        snap.targetColor = Math.floor(Math.random() * 4);
        snap.phaseTimer = Math.max(1.8, 3.4 - (snap.wave - 1) * 0.25);
      }
    }

    for (const pl of list) {
      if (!pl.alive) {
        pl.y = Math.max(-6, pl.y - 14 * dt);
        continue;
      }
      pl.score += dt * 4;
      pl.pushCd = Math.max(0, pl.pushCd - dt);
      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      if (Math.hypot(mx, mz) > 0.08) {
        pl.x += mx * 5.0 * dt;
        pl.z += mz * 5.0 * dt;
        pl.yaw = Math.atan2(mx, mz);
      }

      // Empurrao leve
      if (inp?.actionA && pl.pushCd <= 0) {
        pl.pushCd = 1.5;
        for (const other of list) {
          if (other.id === pl.id || !other.alive) continue;
          const dx = other.x - pl.x;
          const dz = other.z - pl.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.55 && d > 0.01) {
            other.vx += (dx / d) * 6.5;
            other.vz += (dz / d) * 6.5;
          }
        }
      }

      const drag = Math.pow(0.05, dt);
      pl.vx *= drag;
      pl.vz *= drag;
      pl.x = Math.max(-HALF - 0.85, Math.min(HALF + 0.85, pl.x + pl.vx * dt));
      pl.z = Math.max(-HALF - 0.85, Math.min(HALF + 0.85, pl.z + pl.vz * dt));

      if (snap.phase === 'drop') {
        const col = getCellColor(pl.x, pl.z, snap.board);
        if (col !== snap.targetColor) pl.alive = false;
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
        targetColor: snap.targetColor,
        phase: snap.phase,
        phaseTimer: snap.phaseTimer,
        scores: sc,
        eliminated: el,
      });
    }

    if (shouldEnd && !finishedRef.current) {
      finishedRef.current = true;
      if (aliveList.length === 1 && list.length > 1) aliveList[0].score += 70;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: Math.round(pl.score) })));
    }
  }

  const pal = PALETTE[hud.targetColor];

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, hud.eliminated)}
      isSpectator={isSpectator}
      bannerText={
        hud.phase === 'choose'
          ? `VÁ PARA: ${pal.name} (${hud.phaseTimer.toFixed(1)}s)`
          : `SOMENTE ${pal.name}!`
      }
      bannerTone={pal.tone}
      pcHint="WASD/Setas: Correr • Espaço: Empurrão leve"
      actionALabel="Empurrar"
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 9.8, 9.6], fov: 44 }}>
        <ColorFloorScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
