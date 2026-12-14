'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarConfig } from '@/types/database';
import { normalizeAvatarConfig } from '@/lib/catalog';
import { buildCharacterRig, CharacterRig, updateCharacterPose } from './avatarBuilder';

export interface ChibiAvatar3DProps {
  config?: AvatarConfig | null;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  pokeAnimation?: string | null;
  pokeRole?: 'sender' | 'target' | 'group';
  groupIndex?: number;
  aimYaw?: number;
  onClick?: () => void;
}

export function ChibiAvatar3D({
  config,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  pokeAnimation = null,
  pokeRole = 'sender',
  groupIndex = 0,
  aimYaw,
  onClick,
}: ChibiAvatar3DProps) {
  const normCfg = useMemo(() => normalizeAvatarConfig(config), [config]);
  const outerRef = useRef<THREE.Group>(null);
  const animStartRef = useRef<number>(0);
  const lastAnimRef = useRef<string | null>(null);
  const phase = useMemo(() => Math.random() * 10, []);

  const rigRef = useRef<CharacterRig | null>(null);
  if (!rigRef.current) {
    rigRef.current = buildCharacterRig(normCfg);
  }

  useEffect(() => {
    rigRef.current?.applyConfig(normCfg);
  }, [normCfg]);

  useEffect(() => {
    const rig = rigRef.current;
    return () => {
      rig?.dispose();
    };
  }, []);

  useFrame((state) => {
    const rig = rigRef.current;
    const outer = outerRef.current;
    if (!rig || !outer) return;

    const t = state.clock.getElapsedTime();
    if (pokeAnimation !== lastAnimRef.current) {
      lastAnimRef.current = pokeAnimation;
      animStartRef.current = t;
    }

    const animElapsed = Math.max(0, t - animStartRef.current);
    updateCharacterPose(
      rig,
      t,
      phase,
      normCfg.mood,
      pokeAnimation,
      pokeRole,
      animElapsed,
      groupIndex
    );

    outer.position.set(position[0], position[1], position[2]);
    if (typeof aimYaw === 'number') {
      outer.rotation.set(rotation[0], aimYaw, rotation[2]);
    } else {
      outer.rotation.set(rotation[0], rotation[1], rotation[2]);
    }
  });

  function handleClick(e: ThreeEvent<MouseEvent>) {
    if (!onClick) return;
    e.stopPropagation();
    onClick();
  }

  return (
    <group
      ref={outerRef}
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={handleClick}
      onPointerOver={() => {
        if (onClick && typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={() => {
        if (onClick && typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      }}
    >
      <primitive object={rigRef.current.root} />
    </group>
  );
}
