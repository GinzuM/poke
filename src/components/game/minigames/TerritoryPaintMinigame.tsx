'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';
import { PEDESTAL_COLORS } from '@/lib/catalog';

const N = 26; // Grade 26x26 = 676 celulas (leve no WebGL e Flood Fill instantaneo)
const CELL = 0.44;
const HALF = ((N - 1) * CELL) / 2;

interface PaperPlayer {
  id: string;
  slot: number; // 1..6
  gx: number; // float em [0, N-1]
  gz: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  hasTrail: boolean;
  respawnTimer: number;
  areaCount: number;
  kills: number;
}

interface PaperSnap {
  timeLeft: number;
  // owner[i]: 0 = neutro, 1..6 = territorio fechado
  owner: number[];
  // trail[i]: 0 = nenhum, 1..6 = rastro aberto vulneravel
  trail: number[];
  players: Record<string, PaperPlayer>;
}

const NEUTRAL_COLOR = new THREE.Color('#19192b');

function PaperScene({
  snapRef,
  participants,
  onTick,
}: {
  snapRef: React.MutableRefObject<PaperSnap>;
  participants: MinigameProps['participants'];
  onTick: (dt: number) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [, setR] = useState(0);
  const acc = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const ownerColors = useMemo(
    () => PEDESTAL_COLORS.map((hex) => new THREE.Color(hex)),
    []
  );
  const trailColors = useMemo(
    () => PEDESTAL_COLORS.map((hex) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.48)),
    []
  );

  // Posiciona as N*N instancias uma unica vez
  useEffect(() => {
    const im = meshRef.current;
    if (!im) return;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        dummy.position.set(c * CELL - HALF, -0.06, r * CELL - HALF);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        im.setColorAt(idx, NEUTRAL_COLOR);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [dummy]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onTick(dt);

    const im = meshRef.current;
    if (im) {
      const snap = snapRef.current;
      for (let i = 0; i < N * N; i++) {
        const tr = snap.trail[i];
        const ow = snap.owner[i];
        const col =
          tr > 0
            ? trailColors[(tr - 1) % trailColors.length]
            : ow > 0
            ? ownerColors[(ow - 1) % ownerColors.length]
            : NEUTRAL_COLOR;
        im.setColorAt(i, col);
      }
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }

    acc.current += dt;
    if (acc.current >= 0.04) {
      acc.current = 0;
      setR((v) => (v + 1) % 10000);
    }
  });

  const snap = snapRef.current;
  const active = participants.filter((p) => p.role === 'active');

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[5, 13, 6]} intensity={0.9} />

      <instancedMesh ref={meshRef} args={[undefined, undefined, N * N]}>
        <boxGeometry args={[CELL - 0.04, 0.12, CELL - 0.04]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>

      {active.map((p) => {
        const pl = snap.players[p.user_id];
        if (!pl || pl.respawnTimer > 0) return null;
        const wx = pl.gx * CELL - HALF;
        const wz = pl.gz * CELL - HALF;
        return (
          <ChibiAvatar3D
            key={p.user_id}
            config={p.profile?.avatar_config}
            position={[wx, 0.04, wz]}
            aimYaw={pl.yaw}
            scale={0.58}
          />
        );
      })}
    </>
  );
}

export function TerritoryPaintMinigame({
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

  const spawns = useMemo(
    () => [
      [4, 4],
      [N - 5, N - 5],
      [N - 5, 4],
      [4, N - 5],
      [Math.floor(N / 2), 4],
      [Math.floor(N / 2), N - 5],
    ],
    []
  );

  const initSnap = useMemo<PaperSnap>(() => {
    const owner = new Array(N * N).fill(0);
    const trail = new Array(N * N).fill(0);
    const players: Record<string, PaperPlayer> = {};

    active.forEach((p, idx) => {
      const slot = idx + 1;
      const [sx, sz] = spawns[idx % spawns.length];
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          owner[(sz + dz) * N + (sx + dx)] = slot;
        }
      }
      players[p.user_id] = {
        id: p.user_id,
        slot,
        gx: sx,
        gz: sz,
        dirX: sx < N / 2 ? 1 : -1,
        dirZ: 0,
        yaw: sx < N / 2 ? Math.PI / 2 : -Math.PI / 2,
        hasTrail: false,
        respawnTimer: 0,
        areaCount: 9,
        kills: 0,
      };
    });

    return { timeLeft: durationSec, owner, trail, players };
  }, [active, spawns, durationSec]);

  const snapRef = useRef<PaperSnap>(initSnap);
  const [hud, setHud] = useState<{ timeLeft: number; scores: Record<string, number> }>({
    timeLeft: durationSec,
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
        snapRef.current = pkt.payload as PaperSnap;
        const sc: Record<string, number> = {};
        Object.values(snapRef.current.players).forEach((pl) => {
          sc[pl.id] = pl.areaCount + pl.kills * 15;
        });
        setHud({ timeLeft: snapRef.current.timeLeft, scores: sc });
      }
    },
  });

  function clearPlayer(snap: PaperSnap, slot: number) {
    for (let i = 0; i < N * N; i++) {
      if (snap.trail[i] === slot) snap.trail[i] = 0;
      if (snap.owner[i] === slot) snap.owner[i] = 0;
    }
  }

  function respawnPlayer(snap: PaperSnap, pl: PaperPlayer) {
    const [sx, sz] = spawns[(pl.slot - 1) % spawns.length];
    pl.gx = sx;
    pl.gz = sz;
    pl.hasTrail = false;
    pl.dirX = sx < N / 2 ? 1 : -1;
    pl.dirZ = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = (sz + dz) * N + (sx + dx);
        snap.owner[idx] = pl.slot;
        if (snap.trail[idx] === pl.slot) snap.trail[idx] = 0;
      }
    }
  }

  // Flood fill a partir das bordas para capturar toda area cercada pelo jogador
  function captureTerritory(snap: PaperSnap, slot: number) {
    for (let i = 0; i < N * N; i++) {
      if (snap.trail[i] === slot) {
        snap.trail[i] = 0;
        snap.owner[i] = slot;
      }
    }

    const visited = new Uint8Array(N * N);
    const queue: number[] = [];

    const pushIfOutside = (c: number, r: number) => {
      const idx = r * N + c;
      if (!visited[idx] && snap.owner[idx] !== slot) {
        visited[idx] = 1;
        queue.push(idx);
      }
    };

    for (let c = 0; c < N; c++) {
      pushIfOutside(c, 0);
      pushIfOutside(c, N - 1);
    }
    for (let r = 0; r < N; r++) {
      pushIfOutside(0, r);
      pushIfOutside(N - 1, r);
    }

    let head = 0;
    while (head < queue.length) {
      const idx = queue[head++];
      const c = idx % N;
      const r = Math.floor(idx / N);
      if (c > 0) pushIfOutside(c - 1, r);
      if (c < N - 1) pushIfOutside(c + 1, r);
      if (r > 0) pushIfOutside(c, r - 1);
      if (r < N - 1) pushIfOutside(c, r + 1);
    }

    for (let i = 0; i < N * N; i++) {
      if (!visited[i] && snap.owner[i] !== slot) {
        snap.owner[i] = slot;
      }
    }
  }

  function onTick(dt: number) {
    if (!isHost || finishedRef.current) return;
    const snap = snapRef.current;
    snap.timeLeft = Math.max(0, snap.timeLeft - dt);

    const list = Object.values(snap.players);

    for (const pl of list) {
      if (pl.respawnTimer > 0) {
        pl.respawnTimer = Math.max(0, pl.respawnTimer - dt);
        if (pl.respawnTimer <= 0) respawnPlayer(snap, pl);
        continue;
      }

      const inp = inputsRef.current[pl.id];
      const mx = inp?.moveX || 0;
      const mz = -(inp?.moveY || 0);

      // Direcao cardinal (impede virar 180 graus direto em cima do proprio rastro)
      if (Math.hypot(mx, mz) > 0.22) {
        let ndx = 0;
        let ndz = 0;
        if (Math.abs(mx) > Math.abs(mz)) {
          ndx = mx > 0 ? 1 : -1;
        } else {
          ndz = mz > 0 ? 1 : -1;
        }
        if (!(ndx === -pl.dirX && ndz === -pl.dirZ)) {
          pl.dirX = ndx;
          pl.dirZ = ndz;
          pl.yaw = Math.atan2(ndx, ndz);
        }
      }

      const prevC = Math.round(pl.gx);
      const prevR = Math.round(pl.gz);

      const speed = 6.0;
      pl.gx = Math.max(0, Math.min(N - 1, pl.gx + pl.dirX * speed * dt));
      pl.gz = Math.max(0, Math.min(N - 1, pl.gz + pl.dirZ * speed * dt));

      const c = Math.round(pl.gx);
      const r = Math.round(pl.gz);
      const idx = r * N + c;

      if (c !== prevC || r !== prevR) {
        // Cortou a linha de algum rival (ou a propria)
        const hitTrailSlot = snap.trail[idx];
        if (hitTrailSlot > 0) {
          const victim = list.find((v) => v.slot === hitTrailSlot);
          if (victim) {
            clearPlayer(snap, victim.slot);
            victim.respawnTimer = 2.0;
            if (victim.id !== pl.id) {
              pl.kills += 1;
            }
          }
        }

        if (pl.respawnTimer <= 0) {
          if (snap.owner[idx] === pl.slot) {
            if (pl.hasTrail) {
              captureTerritory(snap, pl.slot);
              pl.hasTrail = false;
            }
          } else {
            snap.trail[idx] = pl.slot;
            pl.hasTrail = true;
          }
        }
      }
    }

    // Reconta areas
    const counts = new Array(8).fill(0);
    for (let i = 0; i < N * N; i++) {
      if (snap.owner[i] > 0) counts[snap.owner[i]] += 1;
    }
    for (const pl of list) {
      pl.areaCount = counts[pl.slot] || 0;
    }

    const now = performance.now();
    if (now - lastBcast.current >= 90 || snap.timeLeft <= 0) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      const sc: Record<string, number> = {};
      list.forEach((pl) => {
        sc[pl.id] = pl.areaCount + pl.kills * 15;
      });
      setHud({ timeLeft: snap.timeLeft, scores: sc });
    }

    if (snap.timeLeft <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      onFinishRound(
        list.map((pl) => ({ user_id: pl.id, points: pl.areaCount + pl.kills * 15 }))
      );
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores)}
      isSpectator={isSpectator}
      pcHint="WASD/Setas ou Joystick: Feche áreas e corte a linha dos rivais!"
      showActionA={false}
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 14.5, 5.5], fov: 44 }}>
        <PaperScene snapRef={snapRef} participants={participants} onTick={onTick} />
      </Canvas>
    </GameHudShell>
  );
}
