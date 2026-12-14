'use client';

import React, { useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { clampMoveVector, inputState } from '@/lib/input';

interface TouchControlsProps {
  visible: boolean;
  onFireTap?: () => void;
}

export function TouchControls({ visible, onFireTap }: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [firing, setFiring] = useState(false);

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

  function handleFireDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    inputState.actionA = true;
    setFiring(true);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(15);
    }
    onFireTap?.();
  }

  function handleFireUp(e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    inputState.actionA = false;
    setFiring(false);
  }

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

      {/* Botao flutuante direito (Atirar) */}
      <button
        type="button"
        onPointerDown={handleFireDown}
        onPointerUp={handleFireUp}
        onPointerCancel={handleFireUp}
        style={{ touchAction: 'none' }}
        className={`pointer-events-auto w-20 h-20 rounded-full border-2 font-black text-[10px] uppercase tracking-wider flex flex-col items-center justify-center gap-0.5 shadow-[0_0_24px_rgba(239,68,68,0.55)] transition-transform ${
          firing
            ? 'scale-90 bg-red-500 border-white text-white'
            : 'bg-gradient-to-b from-red-400 to-red-600 border-red-200/80 text-white'
        }`}
      >
        <Crosshair className="w-6 h-6" />
        Atirar
      </button>
    </div>
  );
}
