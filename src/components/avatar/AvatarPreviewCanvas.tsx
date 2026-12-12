'use client';

import React from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { AvatarConfig } from '@/types/database';
import { ChibiAvatar3D } from './ChibiAvatar3D';

export function AvatarPreviewCanvas({
  config,
  heightClass = 'h-64',
  interactive = true,
  pokeAnimation = null,
}: {
  config?: AvatarConfig | null;
  heightClass?: string;
  interactive?: boolean;
  pokeAnimation?: string | null;
}) {
  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden bg-gradient-to-b from-indigo-950/70 to-[#0b0b12] border border-brand-border`}>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 1.15, 2.7], fov: 42 }}
      >
        <ambientLight intensity={0.95} />
        <directionalLight position={[3, 5, 4]} intensity={1.3} />
        <pointLight position={[-3, 2, 2]} intensity={0.6} color="#a855f7" />

        <ChibiAvatar3D config={config} position={[0, -0.45, 0]} pokeAnimation={pokeAnimation} />

        {/* Pedestal */}
        <mesh position={[0, -0.58, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.75, 24]} />
          <meshBasicMaterial color="#1f1f33" />
        </mesh>

        {interactive && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={Math.PI / 1.8}
          />
        )}
      </Canvas>
    </div>
  );
}
