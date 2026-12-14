'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MinigameProps } from '@/types/minigame';
import { useGameNetworking } from '@/lib/gameSession';
import { GameHudShell, buildScoreList } from '@/components/game/GameHudShell';
import { PEDESTAL_COLORS } from '@/lib/catalog';

interface BeatNote {
  id: number;
  lane: number; // 0..3
  timeMs: number;
}

interface RhythmSnap {
  seed: number;
  timeLeft: number;
  elapsedMs: number;
  scores: Record<string, number>;
  combos: Record<string, number>;
}

const LANE_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#38bdf8'];
const LANE_KEYS = ['d', 'f', 'j', 'k'];
const LANE_X = [-2.25, -0.75, 0.75, 2.25];
const HIT_Z = 2.6;
const SPEED_Z_PER_SEC = 8.5;

// Gerador deterministico (Mulberry32) para que todos recebam exatamente a mesma partitura
function generateBeatmap(seed: number, durationSec: number): BeatNote[] {
  let s = seed >>> 0;
  const rand = () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const notes: BeatNote[] = [];
  let id = 1;
  let t = 1800; // 1.8s de preparo inicial
  const endMs = (durationSec - 1.5) * 1000;
  let prevLane = 0;

  while (t < endMs) {
    const lane = Math.floor(rand() * 4);
    const picked = lane === prevLane && rand() < 0.5 ? (lane + 1) % 4 : lane;
    prevLane = picked;
    notes.push({ id: id++, lane: picked, timeMs: Math.round(t) });
    // Acelera levemente no decorrer da musica
    const prog = t / Math.max(1, endMs);
    const step = prog > 0.65 ? (rand() < 0.45 ? 320 : 480) : rand() < 0.3 ? 380 : 540;
    t += step;
  }
  return notes;
}

// Sintetizador percussivo zero-latencia via Web Audio API
function playDrumSynth(ctxRef: React.MutableRefObject<AudioContext | null>, lane: number, hit: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freqs = [110, 175, 240, 360];
    osc.type = lane === 3 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(hit ? freqs[lane] * 1.4 : 75, now);
    osc.frequency.exponentialRampToValueAtTime(hit ? freqs[lane] * 0.5 : 42, now + 0.14);

    gain.gain.setValueAtTime(hit ? 0.25 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {
    // Ignora caso navegador bloqueie audio antes do gesto
  }
}

function RhythmScene({
  notes,
  localElapsedRef,
  hitNotesRef,
  laneFlashRef,
  onTick,
}: {
  notes: BeatNote[];
  localElapsedRef: React.MutableRefObject<number>;
  hitNotesRef: React.MutableRefObject<Set<number>>;
  laneFlashRef: React.MutableRefObject<number[]>;
  onTick: (dt: number) => void;
}) {
  const [, setR] = useState(0);
  const acc = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    onTick(dt);
    for (let i = 0; i < 4; i++) {
      laneFlashRef.current[i] = Math.max(0, laneFlashRef.current[i] - dt * 5);
    }
    acc.current += dt;
    if (acc.current >= 0.025) {
      acc.current = 0;
      setR((v) => (v + 1) % 10000);
    }
  });

  const elapsed = localElapsedRef.current;
  const visibleNotes = notes.filter((n) => {
    if (hitNotesRef.current.has(n.id)) return false;
    const dtSec = (n.timeMs - elapsed) / 1000;
    return dtSec > -0.25 && dtSec < 2.2;
  });

  return (
    <>
      <ambientLight intensity={0.72} />
      <directionalLight position={[3, 10, 6]} intensity={0.95} />

      {/* Pista 3D */}
      <mesh position={[0, -0.1, -4.5]}>
        <boxGeometry args={[6.6, 0.2, 22]} />
        <meshStandardMaterial color="#141328" roughness={0.7} />
      </mesh>

      {/* Divisores das 4 pistas */}
      {[-1.5, 0, 1.5].map((x, i) => (
        <mesh key={i} position={[x, 0.02, -4.5]}>
          <boxGeometry args={[0.05, 0.04, 22]} />
          <meshBasicMaterial color="#312e81" />
        </mesh>
      ))}

      {/* Barra de impacto (4 tambores) */}
      {LANE_X.map((lx, idx) => {
        const flash = laneFlashRef.current[idx];
        return (
          <group key={idx} position={[lx, 0.06, HIT_Z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1 + flash * 0.18, 1 + flash * 0.18, 1]}>
              <ringGeometry args={[0.42, 0.62, 24]} />
              <meshBasicMaterial color={flash > 0.1 ? '#ffffff' : LANE_COLORS[idx]} />
            </mesh>
            <mesh position={[0, -0.02, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.08, 20]} />
              <meshStandardMaterial color={LANE_COLORS[idx]} opacity={0.45} transparent />
            </mesh>
          </group>
        );
      })}

      {/* Notas descendo */}
      {visibleNotes.map((n) => {
        const dtSec = (n.timeMs - elapsed) / 1000;
        const z = HIT_Z - dtSec * SPEED_Z_PER_SEC;
        return (
          <mesh key={n.id} position={[LANE_X[n.lane], 0.16, z]}>
            <cylinderGeometry args={[0.46, 0.46, 0.2, 20]} />
            <meshToonMaterial color={LANE_COLORS[n.lane]} />
          </mesh>
        );
      })}
    </>
  );
}

/**
 * Termometro de pontuacao ao vivo: uma barrinha por jogador enchendo
 * conforme pontua, pra acompanhar os outros durante a musica (nao so no
 * fim). Os scores/combos de todos ja chegam no snapshot do host
 * (broadcast a cada ~90ms), entao aqui e so exibicao, sem trafego novo.
 * Fica na lateral direita, fora das 4 pistas e dos botoes dos tambores.
 */
function ScoreThermometer({
  participants,
  scores,
  combos,
  currentUserId,
  maxScore,
}: {
  participants: MinigameProps['participants'];
  scores: Record<string, number>;
  combos: Record<string, number>;
  currentUserId: string;
  maxScore: number;
}) {
  const active = participants.filter((p) => p.role === 'active');
  if (active.length === 0) return null;
  const leader = Math.max(0, ...active.map((p) => scores[p.user_id] || 0));
  // Escala absoluta (perto do maximo possivel da partitura) pra barra
  // encher ao longo da musica; se alguem passar da estimativa, a escala
  // acompanha o lider pra ninguem estourar o termometro.
  const scale = Math.max(maxScore, leader, 1);
  const rows = active
    .map((p, idx) => ({
      userId: p.user_id,
      name: p.profile?.username || '...',
      score: Math.round(scores[p.user_id] || 0),
      combo: combos[p.user_id] || 0,
      color: PEDESTAL_COLORS[idx % PEDESTAL_COLORS.length],
      isMe: p.user_id === currentUserId,
    }))
    .sort((a, b) => b.score - a.score);

  return (
    <div className="absolute right-1.5 sm:right-3 top-[20%] z-30 w-[92px] sm:w-[148px] rounded-2xl bg-black/60 border border-violet-400/35 backdrop-blur-md px-2 py-2 pointer-events-none shadow-xl">
      <div className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-violet-300 text-center">
        🌡️ Pontuação
      </div>
      <div className="mt-1.5 space-y-1.5">
        {rows.map((r, pos) => (
          <div
            key={r.userId}
            className={`rounded-lg px-1.5 py-1 ${
              r.isMe ? 'bg-amber-950/70 ring-1 ring-amber-400' : 'bg-white/5'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-black leading-none">
              <span className="text-zinc-400 shrink-0">{pos + 1}º</span>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: r.color }}
              />
              <span className="truncate text-white">{r.isMe ? 'Você' : r.name}</span>
              {r.combo >= 5 && (
                <span className="ml-auto shrink-0 text-orange-300">🔥{r.combo}x</span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-300 ease-out"
                  style={{
                    width: `${Math.min(100, (r.score / scale) * 100)}%`,
                    background: `linear-gradient(90deg, ${r.color}, #fbbf24)`,
                  }}
                />
              </div>
              <span className="text-[10px] sm:text-[11px] font-black text-amber-300 shrink-0 tabular-nums">
                {r.score}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RhythmDrumMinigame({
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

  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 999999) + 1);
  const notes = useMemo(() => generateBeatmap(seed, durationSec), [seed, durationSec]);
  const notesById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const snapRef = useRef<RhythmSnap>({
    seed,
    timeLeft: durationSec,
    elapsedMs: 0,
    scores: Object.fromEntries(active.map((p) => [p.user_id, 0])),
    combos: Object.fromEntries(active.map((p) => [p.user_id, 0])),
  });

  const localElapsedRef = useRef(0);
  const hitNotesRef = useRef<Set<number>>(new Set());
  const laneFlashRef = useRef<number[]>([0, 0, 0, 0]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const hostValidatedNotesRef = useRef<Record<string, Set<number>>>({});
  const finishedRef = useRef(false);
  const lastBcast = useRef(0);

  const [feedback, setFeedback] = useState<{ text: string; tone: 'emerald' | 'amber' | 'red' } | null>(
    null
  );
  const [hud, setHud] = useState<{
    timeLeft: number;
    scores: Record<string, number>;
    combos: Record<string, number>;
    combo: number;
  }>({
    timeLeft: durationSec,
    scores: snapRef.current.scores,
    combos: snapRef.current.combos,
    combo: 0,
  });

  const { isHost, transportRef } = useGameNetworking({
    channel,
    currentUserId,
    hostId,
    isSpectator,
    enableMovementInput: false,
    onPacket: (pkt) => {
      if (pkt.type === 'state' && !isHost) {
        const s = pkt.payload as RhythmSnap;
        if (s.seed !== seed) {
          setSeed(s.seed);
          hitNotesRef.current.clear();
        }
        snapRef.current = s;
        // Sincronizacao suave do relogio local (evita saltos bruscos de ping)
        if (Math.abs(localElapsedRef.current - s.elapsedMs) > 220) {
          localElapsedRef.current = s.elapsedMs;
        }
        setHud({
          timeLeft: s.timeLeft,
          scores: { ...s.scores },
          combos: { ...s.combos },
          combo: s.combos[currentUserId] || 0,
        });
      } else if (pkt.type === 'beat_hit' && isHost) {
        // Hardening: valida no Host se a nota existe, nao foi duplicada e respeita janela temporal
        if (!hostValidatedNotesRef.current[pkt.from]) {
          hostValidatedNotesRef.current[pkt.from] = new Set();
        }
        if (hostValidatedNotesRef.current[pkt.from].has(pkt.noteId)) return;

        const note = notesById.get(pkt.noteId);
        if (!note || note.lane !== pkt.lane) return;
        const absOff = Math.abs(pkt.offsetMs);
        if (absOff > 210) return;

        // Confere se o tempo decorrido no servidor e plausivel (tolerancia de latencia 1.2s)
        if (Math.abs(snapRef.current.elapsedMs - note.timeMs) > 1200) return;

        hostValidatedNotesRef.current[pkt.from].add(pkt.noteId);
        const combo = (snapRef.current.combos[pkt.from] || 0) + 1;
        snapRef.current.combos[pkt.from] = combo;
        const basePts = absOff <= 75 ? 20 : 12;
        const mult = 1 + Math.min(combo, 20) * 0.05;
        snapRef.current.scores[pkt.from] =
          (snapRef.current.scores[pkt.from] || 0) + Math.round(basePts * mult);
      }
    },
  });

  function triggerLane(lane: number) {
    if (isSpectator || finishedRef.current) return;
    laneFlashRef.current[lane] = 1;
    const elapsed = localElapsedRef.current;

    let best: BeatNote | null = null;
    let bestDiff = 9999;
    for (const n of notes) {
      if (n.lane !== lane || hitNotesRef.current.has(n.id)) continue;
      const diff = Math.abs(n.timeMs - elapsed);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = n;
      }
    }

    if (best && bestDiff <= 195) {
      hitNotesRef.current.add(best.id);
      playDrumSynth(audioCtxRef, lane, true);
      setFeedback(
        bestDiff <= 75
          ? { text: 'PERFEITO!', tone: 'emerald' }
          : { text: 'BOM!', tone: 'amber' }
      );
      transportRef.current?.sendToHost({
        type: 'beat_hit',
        from: currentUserId,
        noteId: best.id,
        lane,
        offsetMs: Math.round(elapsed - best.timeMs),
        clientElapsedMs: Math.round(elapsed),
      });
    } else {
      playDrumSynth(audioCtxRef, lane, false);
      setFeedback({ text: 'ERRO!', tone: 'red' });
    }
  }

  // Atalhos PC: D, F, J, K
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const idx = LANE_KEYS.indexOf(e.key.toLowerCase());
      if (idx !== -1) triggerLane(idx);
    };
    window.addEventListener('keydown', onDown);
    return () => window.removeEventListener('keydown', onDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, isSpectator]);

  function onTick(dt: number) {
    if (finishedRef.current) return;
    localElapsedRef.current += dt * 1000;

    if (!isHost) return;
    const snap = snapRef.current;
    snap.elapsedMs = localElapsedRef.current;
    snap.timeLeft = Math.max(0, durationSec - snap.elapsedMs / 1000);

    const now = performance.now();
    if (now - lastBcast.current >= 90 || snap.timeLeft <= 0) {
      lastBcast.current = now;
      transportRef.current?.broadcastFromHost({ type: 'state', payload: snap });
      setHud({
        timeLeft: snap.timeLeft,
        scores: { ...snap.scores },
        combos: { ...snap.combos },
        combo: snap.combos[currentUserId] || 0,
      });
    }

    if (snap.timeLeft <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      onFinishRound(
        active.map((p) => ({
          user_id: p.user_id,
          points: Math.round(snap.scores[p.user_id] || 0),
        }))
      );
    }
  }

  return (
    <GameHudShell
      timeLeft={hud.timeLeft}
      scores={buildScoreList(participants, hud.scores)}
      isSpectator={isSpectator}
      bannerText={
        feedback ? `${feedback.text}${hud.combo > 2 ? ` • ${hud.combo}x` : ''}` : 'TOQUE NO RITMO!'
      }
      bannerTone={feedback?.tone || 'violet'}
      pcHint="PC: Teclas D / F / J / K • Celular: Toque nos 4 tambores abaixo"
      showTouchControls={false}
      overlayExtra={
        <>
          <ScoreThermometer
            participants={participants}
            scores={hud.scores}
            combos={hud.combos}
            currentUserId={currentUserId}
            maxScore={notes.length * 26}
          />
          {!isSpectator && (
          <div
            className="absolute inset-x-3 bottom-8 z-30 grid grid-cols-4 gap-2 max-w-xl mx-auto"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {LANE_KEYS.map((key, idx) => (
              <button
                key={key}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerLane(idx);
                }}
                style={{
                  touchAction: 'none',
                  borderColor: LANE_COLORS[idx],
                  backgroundColor: `${LANE_COLORS[idx]}33`,
                }}
                className="h-16 sm:h-20 rounded-2xl border-2 font-black text-lg text-white active:scale-95 transition backdrop-blur-md shadow-xl flex flex-col items-center justify-center"
              >
                <span>{key.toUpperCase()}</span>
                <span className="text-[9px] uppercase opacity-80">Tambor {idx + 1}</span>
              </button>
            ))}
          </div>
          )}
        </>
      }
    >
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 5.8, 7.6], fov: 46 }}>
        <RhythmScene
          notes={notes}
          localElapsedRef={localElapsedRef}
          hitNotesRef={hitNotesRef}
          laneFlashRef={laneFlashRef}
          onTick={onTick}
        />
      </Canvas>
    </GameHudShell>
  );
}
