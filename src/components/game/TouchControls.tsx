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

  const MAX_RADIUS = 44;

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
      className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex items-end justify-between px-5 pb-6 select-none"
      style={{
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* JOYSTICK VIRTUAL ESQUERDO (MIRA) */}
      <div
        ref={baseRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto relative w-28 h-28 rounded-full bg-zinc-900/65 border-2 border-violet-400/50 backdrop-blur-sm flex items-center justify-center"
      >
        <div
          className="w-12 h-12 rounded-full bg-brand-accent/90 border-2 border-white/70 shadow-lg"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
        <span className="absolute -top-5 text-[10px] font-bold uppercase tracking-wider text-zinc-300/80">
          Mira
        </span>
      </div>

      {/* BOTAO FLUTUANTE DIREITO (ATIRAR) */}
      <button
        type="button"
        onPointerDown={handleFireDown}
        onPointerUp={handleFireUp}
        onPointerCancel={handleFireUp}
        style={{ touchAction: 'none' }}
        className={`pointer-events-auto w-24 h-24 rounded-full border-2 font-black text-xs uppercase tracking-wider flex flex-col items-center justify-center gap-1 shadow-xl backdrop-blur-sm transition-transform ${
          firing
            ? 'scale-95 bg-red-500 border-white text-white'
            : 'bg-red-600/80 border-red-300/70 text-white'
        }`}
      >
        <Crosshair className="w-7 h-7" />
        Atirar
      </button>
    </div>
  );
}
