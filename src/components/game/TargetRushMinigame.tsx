'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Monitor, Smartphone, Timer } from 'lucide-react';
import { LobbyParticipant } from '@/types/database';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { TouchControls } from './TouchControls';
import { clampMoveVector, inputState, resetInputState } from '@/lib/input';
import { GamePacket, HybridGameTransport } from '@/lib/webrtc';
import { PEDESTAL_COLORS } from '@/lib/catalog';

interface TargetEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind: 'normal' | 'gold' | 'bomb';
}

interface SnapshotState {
  timeLeft: number;
  targets: TargetEntity[];
  scores: Record<string, number>;
  aims: Record<string, { x: number; y: number }>;
}

interface TargetRushProps {
  minigameId: string;
  durationSec: number;
  channel: RealtimeChannel;
  currentUserId: string;
  hostId: string;
  participants: LobbyParticipant[];
  isSpectator: boolean;
  onFinishRound: (scores: { user_id: string; points: number }[]) => void;
}

const ARENA_X = 4.2;
const ARENA_Y_MIN = 0.7;
const ARENA_Y_MAX = 3.5;

// Ajusta camera dinamicamente para caber a parede inteira sem cortar o topo em mobile/desktop
function ResponsiveArenaCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const camZ = aspect < 1 ? 10.5 : aspect > 1.85 ? 7.4 : 6.8;
    const camY = aspect < 1 ? 2.15 : 2.1;
    camera.position.set(0, camY, camZ);
    camera.lookAt(0, 1.95, -2.5);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function ArenaScene({
  snapshotRef,
  localAimRef,
  participants,
  currentUserId,
  isSpectator,
  onStepLocal,
}: {
  snapshotRef: React.MutableRefObject<SnapshotState>;
  localAimRef: React.MutableRefObject<{ x: number; y: number }>;
  participants: LobbyParticipant[];
  currentUserId: string;
  isSpectator: boolean;
  onStepLocal: (dt: number) => void;
}) {
  const [, setTick] = useState(0);
  const accRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onStepLocal(dt);
    accRef.current += dt;
    if (accRef.current >= 0.033) {
      accRef.current = 0;
      setTick((t) => (t + 1) % 10000);
    }
  });

  const snap = snapshotRef.current;
  const active = participants.filter((p) => p.role === 'active');

  return (
    <>
      <ResponsiveArenaCamera />
      <ambientLight intensity={0.68} />
      <hemisphereLight args={['#c4b5fd', '#141428', 0.45]} />
      <directionalLight position={[4, 7, 5]} intensity={1.0} />

      <gridHelper args={[24, 24, '#2d235a', '#14142a']} position={[0, -0.45, 0]} />

      {/* Parede dos alvos com moldura neon completa */}
      <group position={[0, 2.1, -3.1]}>
        <mesh>
          <planeGeometry args={[10.4, 4.4]} />
          <meshStandardMaterial color="#1a1736" roughness={0.85} />
        </mesh>
        {/* Moldura superior e inferior visiveis para referencia espacial */}
        <mesh position={[0, 2.22, 0.04]}>
          <boxGeometry args={[10.5, 0.08, 0.08]} />
          <meshBasicMaterial color="#8b5cf6" />
        </mesh>
        <mesh position={[0, -2.22, 0.04]}>
          <boxGeometry args={[10.5, 0.08, 0.08]} />
          <meshBasicMaterial color="#8b5cf6" />
        </mesh>
      </group>

      {/* Avatares dos jogadores na bancada */}
      {active.map((p, idx) => {
        const spread = active.length > 1 ? (idx - (active.length - 1) / 2) * 1.35 : 0;
        const aim =
          p.user_id === currentUserId
            ? localAimRef.current
            : snap.aims[p.user_id] || { x: 0, y: 2.1 };
        const yaw = Math.atan2(aim.x - spread, -4.5);
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[spread, -0.42, 1.35]}
            aimYaw={yaw}
            scale={0.68}
          />
        );
      })}

      {/* Alvos 3D virados para a camera */}
      {snap.targets.map((tg) => {
        const color =
          tg.kind === 'gold' ? '#f59e0b' : tg.kind === 'bomb' ? '#27272a' : '#f43f5e';
        const ringColor =
          tg.kind === 'gold' ? '#fef08a' : tg.kind === 'bomb' ? '#ef4444' : '#ffffff';
        return (
          <group key={tg.id} position={[tg.x, tg.y, -2.85]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[tg.radius, tg.radius, 0.14, 22]} />
              <meshToonMaterial color={color} />
            </mesh>
            <mesh position={[0, 0, 0.08]}>
              <ringGeometry args={[tg.radius * 0.42, tg.radius * 0.68, 20]} />
              <meshBasicMaterial color={ringColor} />
            </mesh>
            <mesh position={[0, 0, 0.085]}>
              <circleGeometry args={[tg.radius * 0.22, 14]} />
              <meshBasicMaterial color={tg.kind === 'bomb' ? '#ef4444' : ringColor} />
            </mesh>
          </group>
        );
      })}

      {/* Mira local */}
      {!isSpectator && (
        <group position={[localAimRef.current.x, localAimRef.current.y, -2.62]}>
          <mesh>
            <ringGeometry args={[0.17, 0.24, 24]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
          <mesh>
            <circleGeometry args={[0.055, 12]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        </group>
      )}
    </>
  );
}

export function TargetRushMinigame({
  minigameId,
  durationSec,
  channel,
  currentUserId,
  hostId,
  participants,
  isSpectator,
  onFinishRound,
}: TargetRushProps) {
  const isHost = currentUserId === hostId;
  const [showTouch, setShowTouch] = useState(false);
  const [hud, setHud] = useState<{ timeLeft: number; scores: Record<string, number> }>({
    timeLeft: durationSec,
    scores: {},
  });

  const localAimRef = useRef({ x: 0, y: 2.1 });
  const keysRef = useRef<Set<string>>(new Set());
  const transportRef = useRef<HybridGameTransport | null>(null);
  const finishedRef = useRef(false);
  const lastShotByPlayerRef = useRef<Record<string, number>>({});
  const nextTargetIdRef = useRef(1);
  const lastBroadcastRef = useRef(0);
  const lastAimSendRef = useRef(0);
  const localLastFireRef = useRef(0);

  const snapshotRef = useRef<SnapshotState>({
    timeLeft: durationSec,
    targets: [],
    scores: {},
    aims: {},
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShowTouch(window.matchMedia('(pointer: coarse)').matches);
    }
    resetInputState();
    return () => resetInputState();
  }, []);

  const variant = {
    speedMult: minigameId === 'alvos_moveis' ? 2.2 : minigameId === 'tiro_relampago' ? 1.4 : 0.75,
    targetCount: minigameId === 'chuva_dourada' ? 6 : 5,
    radiusMult: minigameId === 'tiro_relampago' ? 0.8 : 1.0,
    goldChance: minigameId === 'chuva_dourada' ? 0.45 : 0.22,
    bombChance: minigameId === 'alvos_moveis' ? 0.22 : 0.14,
  };

  function spawnTarget(): TargetEntity {
    const r = Math.random();
    const kind: TargetEntity['kind'] =
      r < variant.goldChance
        ? 'gold'
        : r < variant.goldChance + variant.bombChance
        ? 'bomb'
        : 'normal';
    const baseRadius = kind === 'gold' ? 0.38 : 0.5;
    return {
      id: nextTargetIdRef.current++,
      x: (Math.random() * 2 - 1) * (ARENA_X - 0.7),
      y: ARENA_Y_MIN + Math.random() * (ARENA_Y_MAX - ARENA_Y_MIN - 0.35),
      vx: (Math.random() * 2 - 1) * variant.speedMult,
      vy: (Math.random() * 2 - 1) * (variant.speedMult * 0.45),
      radius: baseRadius * variant.radiusMult,
      kind,
    };
  }

  function handleHostShot(from: string, aimX: number, aimY: number) {
    const now = performance.now();
    if (now - (lastShotByPlayerRef.current[from] || 0) < 200) return;
    lastShotByPlayerRef.current[from] = now;

    const cx = Math.max(-ARENA_X, Math.min(ARENA_X, aimX));
    const cy = Math.max(ARENA_Y_MIN, Math.min(ARENA_Y_MAX, aimY));
    const snap = snapshotRef.current;

    const hitIdx = snap.targets.findIndex(
      (t) => Math.hypot(t.x - cx, t.y - cy) <= t.radius + 0.24
    );

    if (hitIdx !== -1) {
      const target = snap.targets[hitIdx];
      const delta = target.kind === 'gold' ? 25 : target.kind === 'bomb' ? -10 : 10;
      snap.scores[from] = Math.max(0, (snap.scores[from] || 0) + delta);
      snap.targets.splice(hitIdx, 1);
      snap.targets.push(spawnTarget());
    }
  }

  function fireLocalShot() {
    if (isSpectator || finishedRef.current) return;
    const now = performance.now();
    if (now - localLastFireRef.current < 220) return;
    localLastFireRef.current = now;

    transportRef.current?.sendToHost({
      type: 'shot',
      from: currentUserId,
      aimX: localAimRef.current.x,
      aimY: localAimRef.current.y,
      ts: now,
    });
  }

  useEffect(() => {
    const initScores: Record<string, number> = {};
    participants
      .filter((p) => p.role === 'active')
      .forEach((p) => {
        initScores[p.user_id] = 0;
      });

    snapshotRef.current = {
      timeLeft: durationSec,
      targets: isHost ? Array.from({ length: variant.targetCount }, () => spawnTarget()) : [],
      scores: initScores,
      aims: {},
    };
    setHud({ timeLeft: durationSec, scores: initScores });

    const transport = new HybridGameTransport(channel, currentUserId, hostId, (pkt: GamePacket) => {
      if (pkt.type === 'state' && !isHost) {
        snapshotRef.current = pkt.payload as SnapshotState;
        setHud({
          timeLeft: Math.ceil(pkt.payload.timeLeft),
          scores: { ...pkt.payload.scores },
        });
      } else if (pkt.type === 'shot' && isHost) {
        handleHostShot(pkt.from, pkt.aimX, pkt.aimY);
      } else if (pkt.type === 'aim' && isHost) {
        snapshotRef.current.aims[pkt.from] = { x: pkt.aimX, y: pkt.aimY };
      }
    });

    transportRef.current = transport;
    if (!isHost) transport.connectToHost();
    return () => transport.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, currentUserId, hostId, minigameId]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
      if (k === ' ') fireLocalShot();
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpectator]);

  function onStepLocal(dt: number) {
    if (finishedRef.current) return;

    if (!isSpectator) {
      let kx = 0;
      let ky = 0;
      if (keysRef.current.has('a') || keysRef.current.has('arrowleft')) kx -= 1;
      if (keysRef.current.has('d') || keysRef.current.has('arrowright')) kx += 1;
      if (keysRef.current.has('w') || keysRef.current.has('arrowup')) ky += 1;
      if (keysRef.current.has('s') || keysRef.current.has('arrowdown')) ky -= 1;

      const move = clampMoveVector(kx + inputState.moveX, ky + inputState.moveY);
      const speed = 5.4;
      localAimRef.current.x = Math.max(
        -ARENA_X,
        Math.min(ARENA_X, localAimRef.current.x + move.x * speed * dt)
      );
      localAimRef.current.y = Math.max(
        ARENA_Y_MIN,
        Math.min(ARENA_Y_MAX, localAimRef.current.y + move.y * speed * dt)
      );

      if (inputState.actionA) fireLocalShot();

      const now = performance.now();
      if (now - lastAimSendRef.current > 90) {
        lastAimSendRef.current = now;
        transportRef.current?.sendToHost({
          type: 'aim',
          from: currentUserId,
          aimX: localAimRef.current.x,
          aimY: localAimRef.current.y,
        });
      }
    }

    if (isHost) {
      const snap = snapshotRef.current;
      snap.timeLeft = Math.max(0, snap.timeLeft - dt);

      for (const tg of snap.targets) {
        tg.x += tg.vx * dt;
        tg.y += tg.vy * dt;
        if (tg.x < -ARENA_X + 0.5 || tg.x > ARENA_X - 0.5) tg.vx *= -1;
        if (tg.y < ARENA_Y_MIN + 0.25 || tg.y > ARENA_Y_MAX - 0.25) tg.vy *= -1;
      }

      const now = performance.now();
      if (now - lastBroadcastRef.current >= 66) {
        lastBroadcastRef.current = now;
        transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
        setHud({ timeLeft: Math.ceil(snap.timeLeft), scores: { ...snap.scores } });
      }

      if (snap.timeLeft <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        const results = participants
          .filter((p) => p.role === 'active')
          .map((p) => ({ user_id: p.user_id, points: snap.scores[p.user_id] || 0 }));
        onFinishRound(results);
      }
    }
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (isSpectator || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    localAimRef.current.x = Math.max(-ARENA_X, Math.min(ARENA_X, nx * ARENA_X));
    localAimRef.current.y = Math.max(ARENA_Y_MIN, Math.min(ARENA_Y_MAX, 2.1 + ny * 1.65));
  }

  const activeRanked = participants
    .filter((p) => p.role === 'active')
    .sort((a, b) => (hud.scores[b.user_id] ?? 0) - (hud.scores[a.user_id] ?? 0));

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-violet-500/25 bg-[#090914] select-none">
      {/* HUD SUPERIOR SEM SOBREPOSICAO */}
      <div className="absolute top-2.5 inset-x-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
        {/* Placar compacto esquerda */}
        <div className="flex flex-col gap-1 max-w-[38%]">
          {activeRanked.slice(0, 4).map((p, idx) => (
            <div
              key={p.user_id}
              className="px-2.5 py-1 rounded-full bg-black/70 border border-white/10 text-[11px] font-black flex items-center justify-between gap-2"
              style={{ borderLeftWidth: 3, borderLeftColor: PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length] }}
            >
              <span className="truncate">{p.profile?.username}</span>
              <span className="text-amber-300">{hud.scores[p.user_id] ?? 0}</span>
            </div>
          ))}
        </div>

        {/* Cronometro centro */}
        <div className="px-3.5 py-1.5 rounded-full bg-black/75 border border-red-400/50 text-sm font-black text-white flex items-center gap-1.5 shadow-lg">
          <Timer className="w-4 h-4 text-red-400" />
          {hud.timeLeft}s
        </div>

        {/* Toggle PC / Mobile direita */}
        <div className="pointer-events-auto flex rounded-full bg-black/75 border border-white/15 p-0.5 text-[10px] font-black">
          <button
            type="button"
            onClick={() => setShowTouch(false)}
            className={`px-2 py-1 rounded-full flex items-center gap-1 ${
              !showTouch ? 'bg-violet-600 text-white' : 'text-zinc-400'
            }`}
          >
            <Monitor className="w-3 h-3" /> PC
          </button>
          <button
            type="button"
            onClick={() => setShowTouch(true)}
            className={`px-2 py-1 rounded-full flex items-center gap-1 ${
              showTouch ? 'bg-violet-600 text-white' : 'text-zinc-400'
            }`}
          >
            <Smartphone className="w-3 h-3" /> Touch
          </button>
        </div>
      </div>

      {isSpectator && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-amber-950/90 border border-amber-400/60 text-[11px] font-bold text-amber-200">
          Assistindo — entra na próxima votação
        </div>
      )}

      {/* CANVAS 3D */}
      <div
        className="w-full h-full cursor-crosshair"
        style={{ touchAction: 'none' }}
        onPointerMove={handleCanvasPointerMove}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch') fireLocalShot();
        }}
      >
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, 2.1, 7.2], fov: 46 }}>
          <ArenaScene
            snapshotRef={snapshotRef}
            localAimRef={localAimRef}
            participants={participants}
            currentUserId={currentUserId}
            isSpectator={isSpectator}
            onStepLocal={onStepLocal}
          />
        </Canvas>
      </div>

      {!showTouch && !isSpectator && (
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/70 border border-white/10 text-[10px] text-zinc-300 pointer-events-none whitespace-nowrap">
          Mouse/WASD: Mira • Clique/Espaço: Atirar (Rosa +10 | Ouro +25 | Bomba -10)
        </div>
      )}

      <TouchControls visible={showTouch && !isSpectator} onFireTap={fireLocalShot} />
    </div>
  );
}
