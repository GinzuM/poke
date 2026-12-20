'use client';

import React, { useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { AvatarConfig } from '@/types/database';
import { ChibiAvatar3D } from './ChibiAvatar3D';

function StageGroup({
  config,
  buddyConfig,
  groupConfigs,
  pokeAnimation,
  shiftLeft,
  showGrid,
}: {
  config?: AvatarConfig | null;
  buddyConfig?: AvatarConfig | null;
  groupConfigs?: AvatarConfig[] | null;
  pokeAnimation?: string | null;
  shiftLeft: boolean;
  showGrid: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const size = useThree((s) => s.size);
  const portrait = size.height > size.width;
  const isGroup = Boolean(groupConfigs && groupConfigs.length >= 2);
  const isPair = !isGroup && Boolean(buddyConfig);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    // Painel aberto: no landscape/desktop o boneco vai pra esquerda; no
    // portrait (bottom-sheet embaixo) ele sobe, pra continuar inteiro
    // visivel acima da folha em vez de ficar atras dela.
    const lowLand = !portrait && size.height <= 500;
    const targetX = shiftLeft && !portrait && !lowLand ? -0.95 : 0;
    const targetY = -0.7 + (shiftLeft && portrait ? 0.62 : 0);
    const k = Math.min(1, delta * 7);
    groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, targetX, k);
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, k);
    // Camera enquadra pelo aspect: tela estreita/baixa afasta pra caber
    // cabeca-pes com margem, em vez de cortar (distancia fixa antiga).
    const cam = state.camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const baseZ = isGroup ? 4.9 : isPair ? 4.4 : shiftLeft && lowLand ? 3.05 : 3.65;
    const fitZ = aspect < 1 ? baseZ / Math.max(0.52, aspect * 1.25) : baseZ;
    const targetZ = Math.min(7.2, fitZ);
    cam.position.z = THREE.MathUtils.lerp(cam.position.z, targetZ, k);
    cam.position.y = THREE.MathUtils.lerp(cam.position.y, shiftLeft && portrait ? 0.95 : 0.55, k);
    // Rodada 4: no landscape baixo o painel ocupa os 64vw da direita e o
    // boneco tem a coluna esquerda (36vw). Deslocar o GRUPO e olhar pra
    // ele centralizava o boneco ATRAS do painel (coluna vazia nos prints).
    // O certo e deslocar a CAMERA pra direita: o boneco (x=0) cai no
    // centro da coluna esquerda, em ~18% da largura da tela.
    const halfW = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * targetZ * aspect;
    const camX = shiftLeft && lowLand ? halfW * 0.64 : targetX;
    cam.position.x = THREE.MathUtils.lerp(cam.position.x, camX, k);
    cam.lookAt(cam.position.x, shiftLeft && portrait ? 0.55 : 0.08, 0);
  });

  const pedR = isGroup ? 1.72 : isPair ? 1.38 : 0.92;

  return (
    <>
      {showGrid && (
        <gridHelper
          args={[28, 28, '#2d235a', '#16142c']}
          position={[0, -0.74, 0]}
        />
      )}

      <group ref={groupRef} position={[0, -0.7, 0]}>
        {/* Pedestal neon arcade */}
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[pedR, pedR + 0.1, 0.08, 40]} />
          <meshStandardMaterial color="#1c1636" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.025, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[pedR - 0.01, 0.028, 10, 44]} />
          <meshBasicMaterial color={isGroup ? '#f59e0b' : '#8b5cf6'} />
        </mesh>

        {isGroup && groupConfigs ? (
          groupConfigs.map((cfg, idx) => {
            const n = groupConfigs.length;
            const spread = (idx - (n - 1) / 2) * 0.95;
            return (
              <ChibiAvatar3D
                key={idx}
                config={cfg}
                position={[spread, 0.02, Math.abs(spread) * 0.14]}
                scale={0.88}
                pokeAnimation={pokeAnimation}
                pokeRole={
                  pokeAnimation === 'group_bonk' && idx === Math.floor(n / 2)
                    ? 'sender'
                    : 'group'
                }
                groupIndex={idx}
              />
            );
          })
        ) : (
          <>
            <ChibiAvatar3D
              config={config}
              position={[isPair ? -0.68 : 0, 0.02, 0]}
              rotation={[0, isPair ? 0.35 : 0, 0]}
              pokeAnimation={pokeAnimation}
              pokeRole="sender"
            />
            {buddyConfig && (
              <ChibiAvatar3D
                config={buddyConfig}
                position={[0.68, 0.02, 0]}
                rotation={[0, -0.35, 0]}
                pokeAnimation={pokeAnimation}
                pokeRole="target"
              />
            )}
          </>
        )}
      </group>
    </>
  );
}

export function AvatarPreviewCanvas({
  config,
  buddyConfig = null,
  groupConfigs = null,
  heightClass = 'h-64',
  interactive = true,
  pokeAnimation = null,
  shiftLeft = false,
  fullStage = false,
}: {
  config?: AvatarConfig | null;
  buddyConfig?: AvatarConfig | null;
  groupConfigs?: AvatarConfig[] | null;
  heightClass?: string;
  interactive?: boolean;
  pokeAnimation?: string | null;
  shiftLeft?: boolean;
  fullStage?: boolean;
}) {
  const isGroup = Boolean(groupConfigs && groupConfigs.length >= 2);
  const isPair = !isGroup && Boolean(buddyConfig);
  const camZ = fullStage
    ? isGroup
      ? 4.9
      : isPair
      ? 4.4
      : 3.65
    : isGroup
    ? 4.2
    : isPair
    ? 3.55
    : 3.0;

  return (
    <div
      className={
        fullStage
          ? 'w-full h-full bg-[radial-gradient(circle_at_50%_35%,#29194d_0%,#0b0916_74%)]'
          : `w-full ${heightClass} rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_30%,#28194b_0%,#0c0a18_76%)] border border-violet-500/25`
      }
    >
      <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.55, camZ], fov: 40 }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
        <hemisphereLight args={['#fff2e0', '#352459', 0.95]} />
        <directionalLight position={[3.5, 6.5, 5]} intensity={1.35} />
        <pointLight position={[-4, 2.5, -2.5]} intensity={1.1} color="#ff6b9d" />
        <pointLight position={[4, 2.2, -3]} intensity={0.95} color="#5ec8ff" />
        {/* Rim roxo atras: separa a silhueta do fundo escuro no celular */}
        <directionalLight position={[0, 3.5, -5]} intensity={0.85} color="#a78bfa" />

        <StageGroup
          config={config}
          buddyConfig={buddyConfig}
          groupConfigs={groupConfigs}
          pokeAnimation={pokeAnimation}
          shiftLeft={shiftLeft}
          showGrid={fullStage}
        />

        {interactive && !shiftLeft && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            target={[0, 0.08, 0]}
            minPolarAngle={Math.PI / 2.7}
            maxPolarAngle={Math.PI / 1.92}
          />
        )}
      </Canvas>
    </div>
  );
}
