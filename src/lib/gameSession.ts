'use client';

import { useEffect, useRef } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { clampMoveVector, inputState, resetInputState } from './input';
import { GamePacket, HybridGameTransport } from './webrtc';

export interface PlayerInputFrame {
  moveX: number;
  moveY: number;
  actionA: boolean;
  actionB: boolean;
  updatedAt: number;
}

/**
 * Hook unificado para minigames Host-Authoritative:
 * - Captura teclado PC (WASD/Setas + Espaco + Shift/E) e combina com inputState do TouchControls.
 * - Normaliza vetores no cliente e no Host (impede speed hack).
 * - Envia inputs a ~20Hz para o Host via WebRTC (com fallback Broadcast).
 */
export function useGameNetworking({
  channel,
  currentUserId,
  hostId,
  isSpectator,
  onPacket,
  enableMovementInput = true,
}: {
  channel: RealtimeChannel;
  currentUserId: string;
  hostId: string;
  isSpectator: boolean;
  onPacket: (pkt: GamePacket) => void;
  enableMovementInput?: boolean;
}) {
  const isHost = currentUserId === hostId;
  const transportRef = useRef<HybridGameTransport | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const inputsRef = useRef<Record<string, PlayerInputFrame>>({});
  const onPacketRef = useRef(onPacket);
  onPacketRef.current = onPacket;

  useEffect(() => {
    resetInputState();
    const transport = new HybridGameTransport(channel, currentUserId, hostId, (pkt) => {
      if (pkt.type === 'input' && isHost) {
        // Hardening: normalizacao obrigatoria no Host
        const clamped = clampMoveVector(
          Number.isFinite(pkt.moveX) ? pkt.moveX : 0,
          Number.isFinite(pkt.moveY) ? pkt.moveY : 0
        );
        inputsRef.current[pkt.from] = {
          moveX: clamped.x,
          moveY: clamped.y,
          actionA: Boolean(pkt.actionA),
          actionB: Boolean(pkt.actionB),
          updatedAt: performance.now(),
        };
      }
      onPacketRef.current(pkt);
    });
    transportRef.current = transport;
    if (!isHost) {
      transport.connectToHost();
    }
    return () => {
      transport.dispose();
      resetInputState();
    };
  }, [channel, currentUserId, hostId, isHost]);

  useEffect(() => {
    if (!enableMovementInput) return;

    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enableMovementInput]);

  // Loop de coleta/envio de input local a 20Hz
  useEffect(() => {
    if (!enableMovementInput || isSpectator) return;

    const iv = setInterval(() => {
      let kx = 0;
      let ky = 0;
      const keys = keysRef.current;
      if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
      if (keys.has('d') || keys.has('arrowright')) kx += 1;
      if (keys.has('w') || keys.has('arrowup')) ky += 1;
      if (keys.has('s') || keys.has('arrowdown')) ky -= 1;

      const vec = clampMoveVector(kx + inputState.moveX, ky + inputState.moveY);
      const actA = keys.has(' ') || inputState.actionA;
      const actB = keys.has('shift') || keys.has('e') || inputState.actionB;

      if (isHost) {
        inputsRef.current[currentUserId] = {
          moveX: vec.x,
          moveY: vec.y,
          actionA: actA,
          actionB: actB,
          updatedAt: performance.now(),
        };
      } else {
        transportRef.current?.sendToHost({
          type: 'input',
          from: currentUserId,
          moveX: vec.x,
          moveY: vec.y,
          actionA: actA,
          actionB: actB,
        });
      }
    }, 50);

    return () => clearInterval(iv);
  }, [enableMovementInput, isSpectator, isHost, currentUserId]);

  return {
    isHost,
    transportRef,
    inputsRef,
  };
}
