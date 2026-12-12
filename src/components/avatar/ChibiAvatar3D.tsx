'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarConfig } from '@/types/database';
import { DEFAULT_AVATAR, HAIR_COLORS, OUTFIT_COLORS } from '@/lib/catalog';

interface ChibiAvatar3DProps {
  config?: AvatarConfig | null;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  pokeAnimation?: string | null;
  pokeRole?: 'sender' | 'target';
  aimYaw?: number;
}

// Cria gradientMap 3-tons para cel-shading estilo BuddyPoke sem arquivos externos
function useToonGradient() {
  return useMemo(() => {
    const data = new Uint8Array([95, 95, 95, 255, 180, 180, 180, 255, 255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }, []);
}

function OutlinedMesh({
  geometry,
  color,
  gradientMap,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  outlineScale = 1.07,
}: {
  geometry: React.ReactNode;
  color: string;
  gradientMap: THREE.DataTexture;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  outlineScale?: number;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh castShadow receiveShadow>
        {geometry}
        <meshToonMaterial color={color} gradientMap={gradientMap} />
      </mesh>
      <mesh scale={[outlineScale, outlineScale, outlineScale]}>
        {geometry}
        <meshBasicMaterial color="#0b0b12" side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

export function ChibiAvatar3D({
  config,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  pokeAnimation = null,
  pokeRole = 'sender',
  aimYaw,
}: ChibiAvatar3DProps) {
  const cfg = config || DEFAULT_AVATAR;
  const outfitPalette = OUTFIT_COLORS[cfg.outfit] || OUTFIT_COLORS.outfit_default;
  const hairColor = HAIR_COLORS[cfg.hair] || HAIR_COLORS.hair_default;
  const gradientMap = useToonGradient();

  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (!rootRef.current || !headRef.current || !leftArmRef.current || !rightArmRef.current) return;

    // Reset suave
    let bobY = Math.sin(t * 3) * 0.04;
    let bodyRotZ = 0;
    let bodyPosX = 0;
    let headRotZ = Math.sin(t * 2) * 0.05;
    let lArmZ = 0.25 + Math.sin(t * 2.5) * 0.08;
    let rArmZ = -0.25 - Math.sin(t * 2.5) * 0.08;
    let lArmX = 0;
    let rArmX = 0;
    let rLegX = 0;

    // Animacoes por humor (idle)
    if (cfg.mood === 'mood_hype') {
      bobY = Math.abs(Math.sin(t * 6.5)) * 0.18;
      lArmZ = 2.4 + Math.sin(t * 10) * 0.2;
      rArmZ = -2.4 - Math.sin(t * 10) * 0.2;
    } else if (cfg.mood === 'mood_angry') {
      bodyRotZ = Math.sin(t * 18) * 0.03;
      lArmZ = 0.55;
      rArmZ = -0.55;
    } else if (cfg.mood === 'mood_cool') {
      headRotZ = 0.08;
      lArmZ = 0.15;
      rArmZ = -0.15;
    } else if (cfg.mood === 'mood_love') {
      headRotZ = Math.sin(t * 3.5) * 0.14;
      bobY = Math.sin(t * 4) * 0.07;
    }

    // Sobrescreve com animacao de Poke / Emote sincronizada
    if (pokeAnimation) {
      if (pokeAnimation === 'poke_wave') {
        rArmZ = -2.5 + Math.sin(t * 12) * 0.35;
      } else if (pokeAnimation === 'poke_hug') {
        lArmX = -1.2;
        rArmX = -1.2;
        bodyPosX = pokeRole === 'sender' ? Math.sin(t * 5) * 0.18 : -Math.sin(t * 5) * 0.18;
      } else if (pokeAnimation === 'poke_bonk') {
        if (pokeRole === 'sender') {
          rArmX = -1.5 + Math.sin(t * 12) * 0.9;
        } else {
          bobY = -Math.abs(Math.sin(t * 12)) * 0.15;
          headRotZ = Math.sin(t * 20) * 0.25;
        }
      } else if (pokeAnimation === 'poke_kick') {
        if (pokeRole === 'sender') {
          rLegX = -1.4 * Math.abs(Math.sin(t * 6));
          bodyRotZ = 0.22;
        } else {
          bodyPosX = Math.abs(Math.sin(t * 6)) * 0.45;
          bodyRotZ = -Math.abs(Math.sin(t * 6)) * 0.55;
          bobY = Math.abs(Math.sin(t * 6)) * 0.25;
        }
      } else if (pokeAnimation === 'emote_dance') {
        bodyRotZ = Math.sin(t * 8) * 0.22;
        bobY = Math.abs(Math.sin(t * 8)) * 0.15;
        lArmZ = 1.6 + Math.sin(t * 8) * 0.8;
        rArmZ = -1.6 + Math.sin(t * 8) * 0.8;
      } else if (pokeAnimation === 'emote_taunt' || pokeAnimation === 'emote_gg') {
        bobY = Math.abs(Math.sin(t * 7)) * 0.2;
        lArmZ = 2.6;
        rArmZ = -2.6;
      }
    }

    rootRef.current.position.y = position[1] + bobY;
    rootRef.current.position.x = position[0] + bodyPosX;
    rootRef.current.rotation.z = bodyRotZ;
    if (typeof aimYaw === 'number') {
      rootRef.current.rotation.y = aimYaw;
    }

    headRef.current.rotation.z = headRotZ;
    leftArmRef.current.rotation.z = lArmZ;
    rightArmRef.current.rotation.z = rArmZ;
    leftArmRef.current.rotation.x = lArmX;
    rightArmRef.current.rotation.x = rArmX;
    if (rightLegRef.current) rightLegRef.current.rotation.x = rLegX;
    if (leftLegRef.current) leftLegRef.current.rotation.x = 0;
  });

  return (
    <group ref={rootRef} position={position} rotation={rotation} scale={scale}>
      {/* CABECA CHIBI (grande, ~45% da altura total) */}
      <group ref={headRef} position={[0, 1.05, 0]}>
        <OutlinedMesh
          geometry={<sphereGeometry args={[0.45, 24, 24]} />}
          color={cfg.skin}
          gradientMap={gradientMap}
        />

        {/* OLHOS E EXPRESSAO FACIAL */}
        <group position={[0, 0.02, 0.41]}>
          {cfg.mood === 'mood_love' ? (
            <>
              <mesh position={[-0.14, 0.03, 0.02]}>
                <sphereGeometry args={[0.075, 12, 12]} />
                <meshBasicMaterial color="#ec4899" />
              </mesh>
              <mesh position={[0.14, 0.03, 0.02]}>
                <sphereGeometry args={[0.075, 12, 12]} />
                <meshBasicMaterial color="#ec4899" />
              </mesh>
            </>
          ) : (
            <>
              <mesh position={[-0.14, 0.03, 0.02]}>
                <sphereGeometry args={[0.065, 12, 12]} />
                <meshBasicMaterial color="#111118" />
              </mesh>
              <mesh position={[-0.12, 0.055, 0.075]}>
                <sphereGeometry args={[0.02, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh position={[0.14, 0.03, 0.02]}>
                <sphereGeometry args={[0.065, 12, 12]} />
                <meshBasicMaterial color="#111118" />
              </mesh>
              <mesh position={[0.16, 0.055, 0.075]}>
                <sphereGeometry args={[0.02, 8, 8]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
            </>
          )}

          {/* Sobrancelhas se pistola/confiante */}
          {cfg.mood === 'mood_angry' && (
            <>
              <mesh position={[-0.14, 0.13, 0.04]} rotation={[0, 0, -0.35]}>
                <boxGeometry args={[0.14, 0.035, 0.02]} />
                <meshBasicMaterial color="#111118" />
              </mesh>
              <mesh position={[0.14, 0.13, 0.04]} rotation={[0, 0, 0.35]}>
                <boxGeometry args={[0.14, 0.035, 0.02]} />
                <meshBasicMaterial color="#111118" />
              </mesh>
            </>
          )}

          {/* Boca */}
          {cfg.mood === 'mood_angry' ? (
            <mesh position={[0, -0.11, 0.02]}>
              <boxGeometry args={[0.14, 0.035, 0.02]} />
              <meshBasicMaterial color="#7f1d1d" />
            </mesh>
          ) : cfg.mood === 'mood_cool' ? (
            <mesh position={[0.02, -0.1, 0.02]} rotation={[0, 0, 0.18]}>
              <boxGeometry args={[0.12, 0.025, 0.02]} />
              <meshBasicMaterial color="#18181b" />
            </mesh>
          ) : (
            <mesh position={[0, -0.11, 0.015]} rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.075, 0.02, 8, 16, Math.PI]} />
              <meshBasicMaterial color="#18181b" />
            </mesh>
          )}
        </group>

        {/* CABELOS */}
        {cfg.hair === 'hair_default' && (
          <OutlinedMesh
            geometry={<sphereGeometry args={[0.47, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.56]} />}
            color={hairColor}
            gradientMap={gradientMap}
            position={[0, 0.04, -0.02]}
          />
        )}
        {cfg.hair === 'hair_spiky' && (
          <group position={[0, 0.25, -0.03]}>
            <OutlinedMesh
              geometry={<sphereGeometry args={[0.46, 18, 18, 0, Math.PI * 2, 0, Math.PI * 0.52]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0, -0.2, 0]}
            />
            {[-0.22, 0, 0.22].map((x, idx) => (
              <OutlinedMesh
                key={idx}
                geometry={<coneGeometry args={[0.15, 0.36, 8]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[x, 0.22, idx === 1 ? 0.08 : -0.02]}
                rotation={[0.2, 0, -x * 1.4]}
              />
            ))}
          </group>
        )}
        {cfg.hair === 'hair_bob' && (
          <group>
            <OutlinedMesh
              geometry={<sphereGeometry args={[0.48, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0, 0.04, -0.03]}
            />
            <OutlinedMesh
              geometry={<boxGeometry args={[0.92, 0.32, 0.45]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0, -0.15, -0.14]}
            />
          </group>
        )}
        {cfg.hair === 'hair_mohawk' && (
          <group>
            <OutlinedMesh
              geometry={<boxGeometry args={[0.16, 0.38, 0.62]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0, 0.44, -0.02]}
            />
          </group>
        )}
        {cfg.hair === 'hair_bun' && (
          <group>
            <OutlinedMesh
              geometry={<sphereGeometry args={[0.47, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.55]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0, 0.04, -0.02]}
            />
            <OutlinedMesh
              geometry={<sphereGeometry args={[0.18, 14, 14]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[-0.36, 0.36, -0.06]}
            />
            <OutlinedMesh
              geometry={<sphereGeometry args={[0.18, 14, 14]} />}
              color={hairColor}
              gradientMap={gradientMap}
              position={[0.36, 0.36, -0.06]}
            />
          </group>
        )}

        {/* ACESSORIOS */}
        {cfg.accessory === 'acc_headphones' && (
          <group>
            <OutlinedMesh
              geometry={<torusGeometry args={[0.48, 0.05, 10, 24, Math.PI]} />}
              color="#7c3aed"
              gradientMap={gradientMap}
              position={[0, 0.06, 0]}
            />
            <OutlinedMesh
              geometry={<cylinderGeometry args={[0.14, 0.14, 0.1, 14]} />}
              color="#18181b"
              gradientMap={gradientMap}
              position={[-0.47, 0.02, 0]}
              rotation={[0, 0, Math.PI / 2]}
            />
            <OutlinedMesh
              geometry={<cylinderGeometry args={[0.14, 0.14, 0.1, 14]} />}
              color="#18181b"
              gradientMap={gradientMap}
              position={[0.47, 0.02, 0]}
              rotation={[0, 0, Math.PI / 2]}
            />
          </group>
        )}
        {cfg.accessory === 'acc_glasses' && (
          <group position={[0, 0.04, 0.45]}>
            <mesh position={[-0.15, 0, 0]}>
              <boxGeometry args={[0.2, 0.12, 0.04]} />
              <meshBasicMaterial color="#09090b" />
            </mesh>
            <mesh position={[0.15, 0, 0]}>
              <boxGeometry args={[0.2, 0.12, 0.04]} />
              <meshBasicMaterial color="#09090b" />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.12, 0.03, 0.03]} />
              <meshBasicMaterial color="#e4e4e7" />
            </mesh>
          </group>
        )}
        {cfg.accessory === 'acc_crown' && (
          <OutlinedMesh
            geometry={<cylinderGeometry args={[0.26, 0.2, 0.22, 6]} />}
            color="#f59e0b"
            gradientMap={gradientMap}
            position={[0, 0.56, 0]}
          />
        )}
        {cfg.accessory === 'acc_halo' && (
          <mesh position={[0, 0.65, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.28, 0.035, 10, 24]} />
            <meshBasicMaterial color="#fde047" />
          </mesh>
        )}
      </group>

      {/* TRONCO */}
      <OutlinedMesh
        geometry={<capsuleGeometry args={[0.25, 0.28, 8, 16]} />}
        color={outfitPalette.primary}
        gradientMap={gradientMap}
        position={[0, 0.42, 0]}
      />
      {/* Detalhe frontal da roupa */}
      <mesh position={[0, 0.45, 0.23]}>
        <boxGeometry args={[0.18, 0.22, 0.05]} />
        <meshToonMaterial color={outfitPalette.secondary} gradientMap={gradientMap} />
      </mesh>

      {/* BRACO ESQUERDO */}
      <group ref={leftArmRef} position={[-0.32, 0.55, 0]}>
        <OutlinedMesh
          geometry={<capsuleGeometry args={[0.085, 0.22, 6, 12]} />}
          color={outfitPalette.primary}
          gradientMap={gradientMap}
          position={[0, -0.14, 0]}
        />
        <OutlinedMesh
          geometry={<sphereGeometry args={[0.09, 10, 10]} />}
          color={cfg.skin}
          gradientMap={gradientMap}
          position={[0, -0.3, 0]}
        />
      </group>

      {/* BRACO DIREITO */}
      <group ref={rightArmRef} position={[0.32, 0.55, 0]}>
        <OutlinedMesh
          geometry={<capsuleGeometry args={[0.085, 0.22, 6, 12]} />}
          color={outfitPalette.primary}
          gradientMap={gradientMap}
          position={[0, -0.14, 0]}
        />
        <OutlinedMesh
          geometry={<sphereGeometry args={[0.09, 10, 10]} />}
          color={cfg.skin}
          gradientMap={gradientMap}
          position={[0, -0.3, 0]}
        />
      </group>

      {/* PERNAS */}
      <group ref={leftLegRef} position={[-0.13, 0.18, 0]}>
        <OutlinedMesh
          geometry={<capsuleGeometry args={[0.095, 0.16, 6, 12]} />}
          color={outfitPalette.pants}
          gradientMap={gradientMap}
          position={[0, -0.12, 0]}
        />
      </group>
      <group ref={rightLegRef} position={[0.13, 0.18, 0]}>
        <OutlinedMesh
          geometry={<capsuleGeometry args={[0.095, 0.16, 6, 12]} />}
          color={outfitPalette.pants}
          gradientMap={gradientMap}
          position={[0, -0.12, 0]}
        />
      </group>
    </group>
  );
}
