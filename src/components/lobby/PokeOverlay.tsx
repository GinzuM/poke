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
    <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-64 sm:w-72 arcade-glass rounded-2xl overflow-hidden pointer-events-none border-violet-400/60">
      <div className="h-36 w-full bg-[radial-gradient(circle_at_50%_30%,#271b54_0%,#0a0a16_75%)]">
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.7, 3.0], fov: 40 }}>
          <ambientLight intensity={0.62} />
          <hemisphereLight args={['#c4b5fd', '#18182b', 0.45]} />
          <directionalLight position={[2, 4, 3]} intensity={0.95} />
          <ChibiAvatar3D
            config={scene.sender.avatar_config}
            position={[isPair ? -0.52 : 0, -0.58, 0]}
            rotation={[0, isPair ? 0.35 : 0, 0]}
            pokeAnimation={scene.itemId}
            pokeRole="sender"
          />
          {scene.target && (
            <ChibiAvatar3D
              config={scene.target.avatar_config}
              position={[0.52, -0.58, 0]}
              rotation={[0, -0.35, 0]}
              pokeAnimation={scene.itemId}
              pokeRole="target"
            />
          )}
        </Canvas>
      </div>
      <div className="px-3 py-1.5 text-[11px] text-center bg-black/70 border-t border-white/10">
        <span className="font-black text-violet-300">{scene.sender.username}</span> {verb}{' '}
        {scene.target && <span className="font-black text-amber-300">{scene.target.username}</span>}
      </div>
    </div>
  );
}
