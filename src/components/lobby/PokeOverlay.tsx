'use client';

import React from 'react';
import { Canvas } from '@react-three/fiber';
import { Profile } from '@/types/database';
import { isGroupEmoteId, POKE_LABELS } from '@/lib/catalog';
import { ChibiAvatar3D } from '@/components/avatar/ChibiAvatar3D';

export interface ActivePokeScene {
  id: string;
  itemId: string;
  sender: Profile;
  target?: Profile | null;
  groupMembers?: Profile[];
  // Bonk Coletivo: ids dos alvos escolhidos (groupMembers guarda os perfis deles)
  targetIds?: string[];
}

export function PokeOverlay({ scene }: { scene: ActivePokeScene | null }) {
  if (!scene) return null;
  const verb = POKE_LABELS[scene.itemId] || 'reagiu com';
  const isBonkColetivo = scene.itemId === 'group_bonk';
  const isGroup =
    !isBonkColetivo && isGroupEmoteId(scene.itemId) && (scene.groupMembers?.length || 0) >= 2;
  const isPair = !isGroup && Boolean(scene.target);
  const groupSlice = isGroup ? (scene.groupMembers || []).slice(0, 4) : [];

  return (
    <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-72 sm:w-80 arcade-glass rounded-2xl overflow-hidden pointer-events-none border-violet-400/60">
      <div className="h-40 w-full bg-[radial-gradient(circle_at_50%_30%,#2c1c59_0%,#0b0918_76%)]">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.55, isGroup ? 4.4 : 3.25], fov: 40 }}
        >
          <hemisphereLight args={['#fff2e0', '#352459', 0.95]} />
          <directionalLight position={[3, 6, 4.5]} intensity={1.3} />
          <pointLight position={[-3, 2, -2]} intensity={0.9} color="#ff6b9d" />

          {isBonkColetivo ? (
            <>
              <ChibiAvatar3D
                config={scene.sender.avatar_config}
                position={[-1.05, -0.68, 0]}
                rotation={[0, 0.35, 0]}
                scale={0.84}
                pokeAnimation={scene.itemId}
                pokeRole="sender"
              />
              {(scene.groupMembers || []).slice(0, 3).map((prof, idx) => (
                <ChibiAvatar3D
                  key={prof.id}
                  config={prof.avatar_config}
                  position={[-0.1 + idx * 0.82, -0.68, 0]}
                  scale={0.84}
                  pokeAnimation={scene.itemId}
                  pokeRole="group"
                  groupIndex={idx}
                />
              ))}
            </>
          ) : isGroup ? (
            groupSlice.map((prof, idx) => {
              const n = groupSlice.length;
              const x = (idx - (n - 1) / 2) * 0.92;
              return (
                <ChibiAvatar3D
                  key={prof.id}
                  config={prof.avatar_config}
                  position={[x, -0.68, 0]}
                  scale={0.84}
                  pokeAnimation={scene.itemId}
                  pokeRole="group"
                  groupIndex={idx}
                />
              );
            })
          ) : (
            <>
              <ChibiAvatar3D
                config={scene.sender.avatar_config}
                position={[isPair ? -0.54 : 0, -0.68, 0]}
                rotation={[0, isPair ? 0.35 : 0, 0]}
                pokeAnimation={scene.itemId}
                pokeRole="sender"
              />
              {scene.target && (
                <ChibiAvatar3D
                  config={scene.target.avatar_config}
                  position={[0.54, -0.68, 0]}
                  rotation={[0, -0.35, 0]}
                  pokeAnimation={scene.itemId}
                  pokeRole="target"
                />
              )}
            </>
          )}
        </Canvas>
      </div>
      <div className="px-3 py-1.5 text-[11px] text-center bg-black/75 border-t border-white/10">
        <span className="font-black text-violet-300">{scene.sender.username}</span> {verb}{' '}
        {scene.target && !isGroup && (
          <span className="font-black text-amber-300">{scene.target.username}</span>
        )}
      </div>
    </div>
  );
}
