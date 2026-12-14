'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Zap, ArrowUp } from 'lucide-react';
import { clampMoveVector, inputState } from '@/lib/input';

interface TouchControlsProps {
  visible: boolean;
  onFireTap?: () => void;
  actionALabel?: string;
  actionBLabel?: string;
  showActionA?: boolean;
  showActionB?: boolean;
  showJoystick?: boolean;
  onActionATap?: () => void;
  onActionBTap?: () => void;
}

export function TouchControls({
  visible,
  onFireTap,
  actionALabel = 'Atirar',
  actionBLabel = 'Dash',
  showActionA = true,
  showActionB = false,
  showJoystick = true,
  onActionATap,
  onActionBTap,
}: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [pressingA, setPressingA] = useState(false);
  const [pressingB, setPressingB] = useState(false);

  // Se esconder/desmontar no meio do toque (virar espectador, alternar
  // PC/Touch segurando o joystick), zera o input para nao ficar "grudado".
  useEffect(() => {
    if (!visible) {
      inputState.moveX = 0;
      inputState.moveY = 0;
      inputState.actionA = false;
      inputState.actionB = false;
      pointerIdRef.current = null;
      setKnob({ x: 0, y: 0 });
      setPressingA(false);
      setPressingB(false);
    }
  }, [visible]);

  useEffect(
    () => () => {
      inputState.moveX = 0;
      inputState.moveY = 0;
      inputState.actionA = false;
      inputState.actionB = false;
    },
    []
  );

  if (!visible) return null;

  const MAX_RADIUS = 38;

  function updateStick(clientX: number, clientY: number) {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, MAX_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;

    setKnob({ x: kx, y: ky });
    const norm = clampMoveVector(kx / MAX_RADIUS, -(ky / MAX_RADIUS));
    inputState.moveX = norm.x;
    inputState.moveY = norm.y;
  }

  function handleStickDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  }

  function handleStickMove(e: React.PointerEvent<HTMLDivElement>) {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  }

  function handleStickUp(e: React.PointerEvent<HTMLDivElement>) {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    inputState.moveX = 0;
    inputState.moveY = 0;
  }

  function handleADown(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    inputState.actionA = true;
    setPressingA(true);
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(15);
    onFireTap?.();
    onActionATap?.();
  }

  function handleAUp(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    inputState.actionA = false;
    setPressingA(false);
  }

  function handleBDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    inputState.actionB = true;
    setPressingB(true);
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(12);
    onActionBTap?.();
  }

  function handleBUp(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    inputState.actionB = false;
    setPressingB(false);
  }

  const iconA =
    actionALabel.toLowerCase().includes('pul') ? (
      <ArrowUp className="w-6 h-6" />
    ) : actionALabel.toLowerCase().includes('dash') ||
      actionALabel.toLowerCase().includes('empurr') ||
      actionALabel.toLowerCase().includes('sprint') ? (
      <Zap className="w-6 h-6" />
    ) : (
      <Crosshair className="w-6 h-6" />
    );

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex items-end justify-between px-4 pb-4 select-none"
      style={{
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* Joystick virtual esquerdo */}
      {showJoystick ? (
        <div
          ref={baseRef}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          style={{ touchAction: 'none' }}
          className="pointer-events-auto relative w-24 h-24 rounded-full bg-zinc-950/65 border-2 border-violet-400/50 backdrop-blur-md flex items-center justify-center shadow-2xl"
        >
          <div
            className="w-11 h-11 rounded-full bg-gradient-to-b from-violet-400 to-violet-600 border-2 border-white/80 shadow-[0_0_16px_rgba(139,92,246,0.7)]"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      ) : (
        <div />
      )}

      {/* Botoes flutuantes direita */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        {showActionB && (
          <button
            type="button"
            onPointerDown={handleBDown}
            onPointerUp={handleBUp}
            onPointerCancel={handleBUp}
            style={{ touchAction: 'none' }}
            className={`w-16 h-16 rounded-full border-2 font-black text-[9px] uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 shadow-xl transition-transform ${
              pressingB
                ? 'scale-90 bg-amber-400 border-white text-zinc-950'
                : 'bg-gradient-to-b from-amber-400 to-amber-600 border-amber-200/80 text-zinc-950'
            }`}
          >
            <Zap className="w-5 h-5" />
            {actionBLabel}
          </button>
        )}

        {showActionA && (
          <button
            type="button"
            onPointerDown={handleADown}
            onPointerUp={handleAUp}
            onPointerCancel={handleAUp}
            style={{ touchAction: 'none' }}
            className={`w-20 h-20 rounded-full border-2 font-black text-[10px] uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 shadow-[0_0_24px_rgba(239,68,68,0.5)] transition-transform ${
              pressingA
                ? 'scale-90 bg-red-500 border-white text-white'
                : 'bg-gradient-to-b from-red-400 to-red-600 border-red-200/80 text-white'
            }`}
          >
            {iconA}
            {actionALabel}
          </button>
        )}
      </div>
    </div>
  );
}
