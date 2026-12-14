'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Gamepad2 } from 'lucide-react';
import { LobbyParticipant } from '@/types/database';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { TouchControls } from './TouchControls';
import { clampMoveVector, inputState, resetInputState } from '@/lib/input';
import { GamePacket, HybridGameTransport } from '@/lib/webrtc';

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

const ARENA_X = 4.6;
const ARENA_Y_MIN = 0.6;
const ARENA_Y_MAX = 3.8;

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
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 7, 5]} intensity={1.3} />
      <pointLight position={[0, 4, 2]} intensity={0.8} color="#8b5cf6" />

      {/* Chao da arena */}
      <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 12]} />
        <meshStandardMaterial color="#141422" />
      </mesh>

      {/* Parede de fundo dos alvos */}
      <mesh position={[0, 2.2, -3.2]}>
        <planeGeometry args={[11, 5.2]} />
        <meshStandardMaterial color="#1d1b33" />
      </mesh>

      {/* Avatares dos jogadores na bancada */}
      {active.map((p, idx) => {
        const spread = active.length > 1 ? (idx - (active.length - 1) / 2) * 1.45 : 0;
        const aim =
          p.user_id === currentUserId
            ? localAimRef.current
            : snap.aims[p.user_id] || { x: 0, y: 2 };
        const yaw = Math.atan2(aim.x - spread, -4.5);
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[spread, -0.25, 1.5]}
            aimYaw={yaw}
            scale={0.75}
          />
        );
      })}

      {/* Alvos 3D */}
      {snap.targets.map((tg) => {
        const color =
          tg.kind === 'gold' ? '#f59e0b' : tg.kind === 'bomb' ? '#ef4444' : '#38bdf8';
        return (
          <group key={tg.id} position={[tg.x, tg.y, -2.9]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[tg.radius, tg.radius, 0.14, 20]} />
              <meshToonMaterial color={color} />
            </mesh>
            <mesh position={[0, 0, 0.08]}>
              <ringGeometry args={[tg.radius * 0.35, tg.radius * 0.65, 16]} />
              <meshBasicMaterial color={tg.kind === 'bomb' ? '#09090b' : '#ffffff'} />
            </mesh>
          </group>
        );
      })}

      {/* Mira local do jogador */}
      {!isSpectator && (
        <group position={[localAimRef.current.x, localAimRef.current.y, -2.7]}>
          <mesh>
            <ringGeometry args={[0.18, 0.25, 24]} />
            <meshBasicMaterial color="#a855f7" />
          </mesh>
          <mesh>
            <circleGeometry args={[0.05, 12]} />
            <meshBasicMaterial color="#ffffff" />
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

  const localAimRef = useRef({ x: 0, y: 2.2 });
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

  // Detecta celular automaticamente (pointer: coarse)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShowTouch(window.matchMedia('(pointer: coarse)').matches);
    }
    resetInputState();
    return () => resetInputState();
  }, []);

  // Parametros dinamicos para os 4 modos/minigames do catalogo MVP
  const variant = {
    speedMult: minigameId === 'alvos_moveis' ? 2.4 : minigameId === 'tiro_relampago' ? 1.5 : 0.7,
    targetCount: minigameId === 'chuva_dourada' ? 7 : 5,
    radiusMult: minigameId === 'tiro_relampago' ? 0.78 : 1.0,
    goldChance: minigameId === 'chuva_dourada' ? 0.45 : 0.22,
    bombChance: minigameId === 'alvos_moveis' ? 0.22 : 0.12,
  };

  function spawnTarget(): TargetEntity {
    const r = Math.random();
    const kind: TargetEntity['kind'] =
      r < variant.goldChance
        ? 'gold'
        : r < variant.goldChance + variant.bombChance
        ? 'bomb'
        : 'normal';
    const baseRadius = kind === 'gold' ? 0.38 : 0.52;
    return {
      id: nextTargetIdRef.current++,
      x: (Math.random() * 2 - 1) * (ARENA_X - 0.8),
      y: ARENA_Y_MIN + Math.random() * (ARENA_Y_MAX - ARENA_Y_MIN - 0.5),
      vx: (Math.random() * 2 - 1) * variant.speedMult,
      vy: (Math.random() * 2 - 1) * (variant.speedMult * 0.5),
      radius: baseRadius * variant.radiusMult,
      kind,
    };
  }

  function handleHostShot(from: string, aimX: number, aimY: number) {
    const now = performance.now();
    // Hardening: cooldown no host (impede rajada/macro)
    if (now - (lastShotByPlayerRef.current[from] || 0) < 200) return;
    lastShotByPlayerRef.current[from] = now;

    const cx = Math.max(-ARENA_X, Math.min(ARENA_X, aimX));
    const cy = Math.max(ARENA_Y_MIN, Math.min(ARENA_Y_MAX, aimY));
    const snap = snapshotRef.current;

    const hitIdx = snap.targets.findIndex(
      (t) => Math.hypot(t.x - cx, t.y - cy) <= t.radius + 0.22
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

  // Inicializa transporte WebRTC + Fallback Broadcast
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
    if (!isHost) {
      transport.connectToHost();
    }

    return () => {
      transport.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, currentUserId, hostId, minigameId]);

  // Teclado PC (WASD / Setas + Espaco)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
      if (k === ' ') fireLocalShot();
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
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

    // 1. Movimento da mira (Teclado + Joystick unificados)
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

      if (inputState.actionA) {
        fireLocalShot();
      }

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

    // 2. Simulacao Host-Authoritative
    if (isHost) {
      const snap = snapshotRef.current;
      snap.timeLeft = Math.max(0, snap.timeLeft - dt);

      for (const tg of snap.targets) {
        tg.x += tg.vx * dt;
        tg.y += tg.vy * dt;
        if (tg.x < -ARENA_X + 0.5 || tg.x > ARENA_X - 0.5) tg.vx *= -1;
        if (tg.y < ARENA_Y_MIN + 0.3 || tg.y > ARENA_Y_MAX - 0.3) tg.vy *= -1;
      }

      const now = performance.now();
      if (now - lastBroadcastRef.current >= 66) {
        lastBroadcastRef.current = now;
        transportRef.current?.broadcastFromHost({
          type: 'state',
          payload: snap,
        });
        setHud({ timeLeft: Math.ceil(snap.timeLeft), scores: { ...snap.scores } });
      }

      if (snap.timeLeft <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        const results = participants
          .filter((p) => p.role === 'active')
          .map((p) => ({
            user_id: p.user_id,
            points: snap.scores[p.user_id] || 0,
          }));
        onFinishRound(results);
      }
    }
  }

  // Mira por mouse no PC: inversao exata da projecao da camera.
  // Camera em [0, 2.3, 5.4] com fov 50, mira renderizada no plano z=-2.7.
  // A conversao antiga (nx * ARENA_X, 2.2 + ny * 1.7) ignorava a
  // perspectiva: a mira ficava "atrasada" em relacao ao mouse, principalmente
  // nas bordas e em janelas largas. Agora o ponto do mundo sob o cursor e
  // calculado com a meia-altura visivel naquele plano, entao a mira fica
  // exatamente embaixo do mouse em qualquer tamanho de janela.
  const AIM_PLANE_Z = -2.7;
  const CAMERA_Y = 2.3;
  const CAMERA_Z = 5.4;
  const CAMERA_FOV_DEG = 50;

  function updateAimFromPointer(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    const dist = CAMERA_Z - AIM_PLANE_Z;
    const halfH = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360) * dist;
    const halfW = halfH * (rect.width / rect.height);
    localAimRef.current.x = Math.max(-ARENA_X, Math.min(ARENA_X, nx * halfW));
    localAimRef.current.y = Math.max(
      ARENA_Y_MIN,
      Math.min(ARENA_Y_MAX, CAMERA_Y + ny * halfH)
    );
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (isSpectator || e.pointerType === 'touch') return;
    updateAimFromPointer(e);
  }

  return (
    <div className="relative w-full h-[68dvh] min-h-[380px] rounded-2xl overflow-hidden border border-brand-border bg-black select-none">
      {/* HUD SUPERIOR */}
      <div className="absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-xl bg-black/75 border border-brand-border text-sm font-black text-amber-300">
          Tempo: {hud.timeLeft}s
        </div>

        <div className="flex flex-wrap gap-1.5">
          {participants
            .filter((p) => p.role === 'active')
            .map((p) => (
              <div
                key={p.user_id}
                className="px-2.5 py-1 rounded-lg bg-black/75 border border-brand-border text-xs font-semibold"
              >
                {p.profile?.username}:{' '}
                <span className="text-violet-300">{hud.scores[p.user_id] ?? 0}</span>
              </div>
            ))}
        </div>

        <button
          type="button"
          onClick={() => setShowTouch((s) => !s)}
          className="pointer-events-auto px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-brand-border text-[11px] flex items-center gap-1 text-zinc-200"
        >
          <Gamepad2 className="w-3.5 h-3.5" /> Touch: {showTouch ? 'ON' : 'OFF'}
        </button>
      </div>

      {isSpectator && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-amber-950/90 border border-amber-500/60 text-xs font-semibold text-amber-200">
          Assistindo — você entra na próxima escolha de jogo!
        </div>
      )}

      {/* CANVAS 3D */}
      <div
        className={`w-full h-full ${isSpectator ? '' : 'cursor-none'}`}
        style={{ touchAction: 'none' }}
        onPointerMove={handleCanvasPointerMove}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch' && !isSpectator) {
            // Atualiza a mira para o ponto clicado antes de atirar, para o
            // tiro sair exatamente onde o mouse esta, mesmo num clique rapido
            // sem pointermove anterior.
            updateAimFromPointer(e);
            fireLocalShot();
          }
        }}
      >
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, CAMERA_Y, CAMERA_Z], fov: CAMERA_FOV_DEG }}>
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

      {/* LEGENDA RAPIDA PC */}
      {!showTouch && !isSpectator && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg bg-black/70 text-[11px] text-zinc-300 pointer-events-none">
          PC: Mouse ou WASD para mirar • Clique ou Espaço para atirar (Azul +10 | Ouro +25 | Bomba -10)
        </div>
      )}

      {/* BOTOES FLUTUANTES MOBILE */}
      <TouchControls visible={showTouch && !isSpectator} onFireTap={fireLocalShot} />
    </div>
  );
}
