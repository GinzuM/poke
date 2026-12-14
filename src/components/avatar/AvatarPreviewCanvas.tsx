'use client';

import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AvatarConfig } from '@/types/database';
import { ChibiAvatar3D } from './ChibiAvatar3D';

function StageGroup({
  config,
  buddyConfig,
  pokeAnimation,
  shiftLeft,
  showGrid,
}: {
  config?: AvatarConfig | null;
  buddyConfig?: AvatarConfig | null;
  pokeAnimation?: string | null;
  shiftLeft: boolean;
  showGrid: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const isPair = Boolean(buddyConfig);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const targetX = shiftLeft ? -0.95 : 0;
    groupRef.current.position.x = THREE.MathUtils.lerp(
      groupRef.current.position.x,
      targetX,
      Math.min(1, delta * 7)
    );
  });

  return (
    <>
      {showGrid && (
        <gridHelper
          args={[28, 28, '#2d235a', '#16142c']}
          position={[0, -0.68, 0]}
        />
      )}

      <group ref={groupRef} position={[0, -0.64, 0]}>
        {/* Pedestal neon arcade */}
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[isPair ? 1.35 : 0.92, isPair ? 1.45 : 1.0, 0.08, 36]} />
          <meshStandardMaterial color="#16162b" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[isPair ? 1.34 : 0.91, 0.028, 10, 40]} />
          <meshBasicMaterial color="#8b5cf6" />
        </mesh>

        {/* Avatar principal */}
        <ChibiAvatar3D
          config={config}
          position={[isPair ? -0.52 : 0, 0.03, 0]}
          rotation={[0, isPair ? 0.35 : 0, 0]}
          pokeAnimation={pokeAnimation}
          pokeRole="sender"
        />

        {/* Parceiro de teste para Pokes em dupla na Loja */}
        {buddyConfig && (
          <ChibiAvatar3D
            config={buddyConfig}
            position={[0.52, 0.03, 0]}
            rotation={[0, -0.35, 0]}
            pokeAnimation={pokeAnimation}
            pokeRole="target"
          />
        )}
      </group>
    </>
  );
}

export function AvatarPreviewCanvas({
  config,
  buddyConfig = null,
  heightClass = 'h-64',
  interactive = true,
  pokeAnimation = null,
  shiftLeft = false,
  fullStage = false,
}: {
  config?: AvatarConfig | null;
  buddyConfig?: AvatarConfig | null;
  heightClass?: string;
  interactive?: boolean;
  pokeAnimation?: string | null;
  shiftLeft?: boolean;
  fullStage?: boolean;
}) {
  const isPair = Boolean(buddyConfig);
  const camZ = fullStage ? (isPair ? 4.2 : 3.55) : isPair ? 3.4 : 2.9;

  return (
    <div
      className={
        fullStage
          ? 'w-full h-full bg-[radial-gradient(circle_at_50%_35%,#1d1742_0%,#090914_72%)]'
          : `w-full ${heightClass} rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_30%,#1e1745_0%,#0b0b16_75%)] border border-violet-500/25`
      }
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.65, camZ], fov: 40 }}
      >
        {/* Iluminacao calibrada para preservar tons de pele e cel-shading */}
        <ambientLight intensity={0.62} />
        <hemisphereLight args={['#c4b5fd', '#18182b', 0.45]} />
        <directionalLight position={[3, 5, 4]} intensity={0.95} />
        <pointLight position={[-3, 2, 2]} intensity={0.45} color="#8b5cf6" />

        <StageGroup
          config={config}
          buddyConfig={buddyConfig}
          pokeAnimation={pokeAnimation}
          shiftLeft={shiftLeft}
          showGrid={fullStage}
        />

        {interactive && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            target={[shiftLeft ? -0.95 : 0, 0.15, 0]}
            minPolarAngle={Math.PI / 2.6}
            maxPolarAngle={Math.PI / 1.95}
          />
        )}
      </Canvas>
    </div>
  );
}
