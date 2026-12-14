'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';
import { PEDESTAL_COLORS } from '@/lib/catalog';

// Desenhos fechados no chao (coordenadas [x, z])
const SHAPES: { name: string; pts: [number, number][] }[] = [
  {
    name: 'ESTRELA',
    pts: Array.from({ length: 11 }, (_, i) => {
      const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 4.4 : 2.1;
      return [Math.cos(ang) * r, Math.sin(ang) * r] as [number, number];
    }),
  },
  {
    name: 'DIAMANTE',
    pts: [
      [0, -4.3],
      [3.8, 0],
      [0, 4.3],
      [-3.8, 0],
      [0, -4.3],
    ],
  },
  {
    name: 'COROA',
    pts: [
      [-4.0, 2.8],
      [-4.0, -2.5],
      [-1.7, 0.2],
      [0, -3.2],
      [1.7, 0.2],
      [4.0, -2.5],
      [4.0, 2.8],
      [-4.0, 2.8],
    ],
  },
  {
    name: 'RAIO',
    pts: [
      [1.2, -4.2],
      [-2.8, 0.4],
      [0.2, 0.4],
      [-1.4, 4.2],
      [2.8, -0.4],
      [-0.2, -0.4],
      [1.2, -4.2],
    ],
  },
];

// Amostra pontos densos ao longo do molde para medir cobertura e erro medio
function sampleShape(pts: [number, number][], samplesPerSeg = 14): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      out.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
    }
  }
  return out;
}

interface TracePlayer {
  id: string;
  x: number;
  z: number;
  angle: number;
  trail: [number, number][];
  accuracy: number;
}

interface TraceSnap {
  timeLeft: number;
  shapeIndex: number;
  players: Record<string, TracePlayer>;
}

function TraceScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<TraceSnap>;
  participants: MinigameProps['participants'];
  onTick: (dt: number) => void;
}) {
  const [, setR] = useState(0);
  const acc = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onTick(dt);
    acc.current += dt;
    if (acc.current >= 0.04) {
      acc.current = 0;
      setR((v) => (v + 1) % 10000);
    }
  });

  const snap = snapRef.current;
  const shape = SHAPES[snap.shapeIndex] || SHAPES[0];
  const active = participants.filter((p) => p.role === 'active');

  const templatePoints3D = useMemo(
    () => shape.pts.map(([x, z]) => [x, 0.06, z] as [number, number, number]),
    [shape]
  );

  return (
    <>
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#c4b5fd', '#141428', 0.45]} />
      <directionalLight position={[4, 12, 6]} intensity={0.95} />

      {/* Gramado / Quadro escuro */}
      <mesh position={[0, -0.2, 0]}>
        <boxGeometry args={[12.5, 0.4, 12.5]} />
        <meshStandardMaterial color="#142921" roughness={0.8} />
      </mesh>

      {/* Linha guia original brilhante */}
      <Line points={templatePoints3D} color="#fbbf24" lineWidth={4} />

      {/* Rastros e Carrinhos dos jogadores */}
      {active.map((p, idx) => {
        const pl = snap.players[p.user_id];
        if (!pl) return null;
        const color = PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length];
        const trail3D =
          pl.trail.length >= 2
            ? pl.trail.map(([x, z]) => [x, 0.09, z] as [number, number, number])
            : null;
        return (
          <group key={p.user_id}>
            {trail3D && <Line points={trail3D} color={color} lineWidth={3} />}
            <group position={[pl.x, 0.04, pl.z]} rotation={[0, pl.angle, 0]}>
              {/* Base do carrinho cortador */}
              <mesh position={[0, 0.14, 0]}>
                <boxGeometry args={[0.56, 0.24, 0.82]} />
                <meshStandardMaterial color={color} />
              </mesh>
              <ChibiAvatar3D
                config={p.profile?.avatar_config}
                position={[0, 0.22, -0.05]}
                scale={0.55}
              />
            </group>
          </group>
        );
      })}
    </>
  );
}

export function ContinuousTraceMinigame({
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

  const initShapeIdx = useMemo(() => Math.floor(Math.random() * SHAPES.length), []);
  const startPt = SHAPES[initShapeIdx].pts[0];

  const initPlayers = useMemo(() => {
    const map: Record<string, TracePlayer> = {};
    active.forEach((p, idx) => {
      const offset = (idx - (active.length - 1) / 2) * 0.45;
      map[p.user_id] = {
        id: p.user_id,
        x: startPt[0] + offset,
        z: startPt[1],
        angle: Math.PI / 2,
        trail: [[startPt[0] + offset, startPt[1]]],
        accuracy: 0,
      };
    });
    return map;
  }, [active, startPt]);

  const snapRef = useRef<TraceSnap>({
    timeLeft: durationSec,
    shapeIndex: initShapeIdx,
    players: initPlayers,
  });

  const samplesRef = useRef<[number, number][]>(sampleShape(SHAPES[initShapeIdx].pts));
  const coveredRef = useRef<Record<string, Set<number>>>({});
  const distAccRef = useRef<Record<string, { sum: number; count: number }>>({});

  const [hud, setHud] = useState<{
    timeLeft: number;
    shapeName: string;
    scores: Record<string, number>;
  }>({
    timeLeft: durationSec,
    shapeName: SHAPES[initShapeIdx].name,
    scores: {},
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
        snapRef.current = pkt.payload as TraceSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = pl.accuracy;
        });
        setHud({
          timeLeft: snapRef.current.timeLeft,
          shapeName: SHAPES[snapRef.current.shapeIndex]?.name || 'DESENHO',
          scores: sc,
        });
      }
    },
  });

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    const samples = samplesRef.current;
    const list = Object.values(snap.players);

    for (const pl of list) {
      if (!coveredRef.current[pl.id]) coveredRef.current[pl.id] = new Set<number>();
      if (!distAccRef.current[pl.id]) distAccRef.current[pl.id] = { sum: 0, count: 0 };

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      // Controle suave de direcao (carrinho NUNCA desliga, sempre anda pra frente!)
      if (Math.hypot(mx, mz) > 0.15) {
        const targetAng = Math.atan2(mx, mz);
        let diff = targetAng - pl.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        pl.angle += Math.max(-3.8 * dt, Math.min(3.8 * dt, diff * 7 * dt));
      }

      const speed = 2.65;
      pl.x = Math.max(-5.6, Math.min(5.6, pl.x + Math.sin(pl.angle) * speed * dt));
      pl.z = Math.max(-5.6, Math.min(5.6, pl.z + Math.cos(pl.angle) * speed * dt));

      const last = pl.trail[pl.trail.length - 1];
      if (!last || Math.hypot(pl.x - last[0], pl.z - last[1]) > 0.22) {
        pl.trail.push([Number(pl.x.toFixed(2)), Number(pl.z.toFixed(2))]);
        if (pl.trail.length > 180) pl.trail.shift();

        // Mede distancia minima ate o molde
        let bestDist = 999;
        let bestIdx = 0;
        for (let i = 0; i < samples.length; i++) {
          const d = Math.hypot(pl.x - samples[i][0], pl.z - samples[i][1]);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestDist < 0.72) {
          coveredRef.current[pl.id].add(bestIdx);
        }
        distAccRef.current[pl.id].sum += bestDist;
        distAccRef.current[pl.id].count += 1;

        const coverage = coveredRef.current[pl.id].size / Math.max(1, samples.length);
        const avgErr = distAccRef.current[pl.id].sum / Math.max(1, distAccRef.current[pl.id].count);
        const precision = Math.max(0, 1 - avgErr / 2.2);
        pl.accuracy = Math.round((coverage * 0.65 + precision * 0.35) * 100);
      }
    }

    const now = performance.now();
    if (now - lastBcast.current >= 80 || snap.timeLeft <= 0) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      list.forEach((pl) => {
        sc[pl.id] = pl.accuracy;
      });
      setHud({
        timeLeft: snap.timeLeft,
        shapeName: SHAPES[snap.shapeIndex].name,
        scores: sc,
      });
    }

    if (snap.timeLeft <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      onFinishRound(list.map((pl) => ({ user_id: pl.id, points: pl.accuracy * 2 })));
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores, undefined, (v) => `${v}%`)}
      isSpectator={isSpectator}
      bannerText={`DESENHE: ${hud.shapeName}`}
      bannerTone="amber"
      pcHint="WASD/Setas ou Joystick: Guiar o carrinho sem parar"
      showActionA={false}
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 13.8, 5.2], fov: 44 }}>
        <TraceScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
