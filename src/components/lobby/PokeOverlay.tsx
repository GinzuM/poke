'use client';

import React from 'react';
import { Canvas } from '@react-three/fiber';
import { Profile } from '@/types/database';
import { POKE_LABELS } from '@/lib/catalog';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';

export interface ActivePokeScene {
  id: string;
  itemId: string;
  sender: Profile;
  target?: Profile | null;
}

export function PokeOverlay({ scene }: { scene: ActivePokeScene | null }) {
  if (!scene) return null;
  const verb = POKE_LABELS[scene.itemId] || 'reagiu com';
  const isPair = Boolean(scene.target);

  return (
    <div className="fixed bottom-4 right-4 z-40 w-72 sm:w-80 bg-brand-panel/95 border border-brand-accent rounded-2xl shadow-2xl overflow-hidden pointer-events-none">
      <div className="h-44 w-full bg-gradient-to-b from-violet-950/70 to-[#0b0b12]">
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.1, 3.1], fov: 42 }}>
          <ambientLight intensity={1} />
          <directionalLight position={[2, 4, 3]} intensity={1.3} />
          <ChibiAvatar3D
            config={scene.sender.avatar_config}
            position={[isPair ? -0.62 : 0, -0.45, 0]}
            rotation={[0, isPair ? 0.35 : 0, 0]}
            pokeAnimation={scene.itemId}
            pokeRole="sender"
          />
          {scene.target && (
            <ChibiAvatar3D
              config={scene.target.avatar_config}
              position={[0.62, -0.45, 0]}
              rotation={[0, -0.35, 0]}
              pokeAnimation={scene.itemId}
              pokeRole="target"
            />
          )}
        </Canvas>
      </div>
      <div className="px-3 py-2 text-xs text-center bg-zinc-950/90 border-t border-brand-border">
        <span className="font-bold text-violet-300">{scene.sender.username}</span> {verb}{' '}
        {scene.target && <span className="font-bold text-amber-300">{scene.target.username}</span>}
      </div>
    </div>
  );
}
