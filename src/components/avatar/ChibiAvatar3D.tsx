'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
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
  onClick?: () => void;
}

// GradientMap 3 tons calibrado (evita branco estourado na pele)
function useToonGradient() {
  return useMemo(() => {
    const data = new Uint8Array([
      122, 122, 122, 255,
      200, 200, 200, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }, []);
}

function ToonOutlined({
  geometry,
  color,
  gradientMap,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  outline = 1.055,
}: {
  geometry: React.ReactNode;
  color: string;
  gradientMap: THREE.DataTexture;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  outline?: number;
}) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh>
        {geometry}
        <meshToonMaterial color={color} gradientMap={gradientMap} />
      </mesh>
      {outline > 1 && (
        <mesh scale={[outline, outline, outline]}>
          {geometry}
          <meshBasicMaterial color="#0b0b14" side={THREE.BackSide} />
        </mesh>
      )}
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
  onClick,
}: ChibiAvatar3DProps) {
  const cfg = config || DEFAULT_AVATAR;
  const outfit = OUTFIT_COLORS[cfg.outfit] || OUTFIT_COLORS.outfit_default;
  const hairColor = HAIR_COLORS[cfg.hair] || HAIR_COLORS.hair_default;
  const gradientMap = useToonGradient();

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const eyesRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);

  // Fase aleatoria por instancia para os bonecos do lobby nao piscarem/respirarem sincronizados igual robos
  const seed = useMemo(() => Math.random() * 10, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime() + seed;
    const animT = state.clock.getElapsedTime();

    if (
      !rootRef.current ||
      !bodyRef.current ||
      !headRef.current ||
      !leftArmRef.current ||
      !rightArmRef.current ||
      !leftLegRef.current ||
      !rightLegRef.current
    ) {
      return;
    }

    // Valores padrao neutros (braços naturalmente para baixo, pernas retas no chao)
    let posX = 0;
    let posY = Math.sin(t * 2.6) * 0.025;
    let bodyRotZ = 0;
    let bodyRotX = 0;
    let headRotX = Math.sin(t * 1.8) * 0.03;
    let headRotZ = Math.sin(t * 1.5) * 0.04;
    let lArmX = Math.sin(t * 2.2) * 0.06;
    let rArmX = -Math.sin(t * 2.2) * 0.06;
    let lArmZ = -0.14; // levemente afastado do corpo para baixo
    let rArmZ = 0.14;
    let lLegX = 0;
    let rLegX = 0;

    // 1. Humor (Idle)
    if (cfg.mood === 'mood_hype') {
      posY = Math.abs(Math.sin(t * 5.8)) * 0.14;
      lArmZ = -2.35 + Math.sin(t * 9) * 0.18;
      rArmZ = 2.35 - Math.sin(t * 9) * 0.18;
      headRotZ = Math.sin(t * 5.8) * 0.08;
    } else if (cfg.mood === 'mood_angry') {
      bodyRotX = 0.06;
      lArmX = -0.35;
      rArmX = -0.35;
      lArmZ = -0.32;
      rArmZ = 0.32;
      headRotX = 0.08;
    } else if (cfg.mood === 'mood_cool') {
      headRotZ = 0.09;
      bodyRotZ = -0.04;
      lArmZ = -0.1;
      rArmZ = 0.1;
    } else if (cfg.mood === 'mood_love') {
      headRotZ = Math.sin(t * 3.2) * 0.12;
      posY = Math.sin(t * 3.2) * 0.045;
      lArmX = -0.45;
      rArmX = -0.45;
    }

    // 2. Sobreposicao limpa de animacoes de Poke / Emote
    if (pokeAnimation) {
      if (pokeAnimation === 'poke_wave') {
        rArmZ = 2.5 + Math.sin(animT * 11) * 0.3;
        rArmX = -0.25;
        headRotZ = -0.1;
        posY = Math.abs(Math.sin(animT * 5.5)) * 0.06;
      } else if (pokeAnimation === 'poke_hug') {
        const lean = Math.sin(animT * 4.5) * 0.14;
        posX = pokeRole === 'sender' ? 0.12 + lean * 0.4 : -0.12 - lean * 0.4;
        lArmX = -1.25;
        rArmX = -1.25;
        lArmZ = 0.18;
        rArmZ = -0.18;
        bodyRotX = 0.08;
      } else if (pokeAnimation === 'poke_bonk') {
        const swing = Math.sin(animT * 8.5);
        if (pokeRole === 'sender') {
          posX = 0.08;
          rArmX = -1.6 + Math.max(0, swing) * 1.3;
          rArmZ = 0.25;
        } else {
          const hit = Math.max(0, swing);
          posY = -hit * 0.08;
          headRotX = hit * 0.25;
          headRotZ = Math.sin(animT * 24) * hit * 0.18;
          lArmZ = -0.6 - hit * 0.5;
          rArmZ = 0.6 + hit * 0.5;
        }
      } else if (pokeAnimation === 'poke_kick') {
        const phase = Math.max(0, Math.sin(animT * 5.5));
        if (pokeRole === 'sender') {
          rLegX = -1.25 * phase;
          bodyRotX = -0.15 * phase;
          lArmZ = -0.6;
          rArmZ = 0.6;
        } else {
          posX = phase * 0.36;
          posY = phase * 0.22;
          bodyRotZ = -phase * 0.48;
          lArmZ = -1.8 * phase;
          rArmZ = 1.8 * phase;
        }
      } else if (pokeAnimation === 'emote_dance') {
        const beat = Math.sin(animT * 7.5);
        posY = Math.abs(beat) * 0.12;
        bodyRotZ = beat * 0.16;
        lArmZ = -1.55 + beat * 0.65;
        rArmZ = 1.55 + beat * 0.65;
        lLegX = beat * 0.32;
        rLegX = -beat * 0.32;
      } else if (pokeAnimation === 'emote_taunt') {
        const bounce = Math.abs(Math.sin(animT * 8));
        posY = bounce * 0.14;
        headRotZ = Math.sin(animT * 8) * 0.16;
        lArmZ = -0.9;
        rArmZ = 0.9;
        lArmX = -0.7;
        rArmX = -0.7;
      } else if (pokeAnimation === 'emote_gg') {
        posY = Math.abs(Math.sin(animT * 6.5)) * 0.16;
        lArmZ = -2.6;
        rArmZ = 2.6;
      }
    }

    rootRef.current.position.set(position[0] + posX, position[1] + posY, position[2]);
    if (typeof aimYaw === 'number') {
      rootRef.current.rotation.y = aimYaw;
    } else {
      rootRef.current.rotation.set(rotation[0], rotation[1], rotation[2]);
    }

    bodyRef.current.rotation.set(bodyRotX, 0, bodyRotZ);
    headRef.current.rotation.set(headRotX, 0, headRotZ);
    leftArmRef.current.rotation.set(lArmX, 0, lArmZ);
    rightArmRef.current.rotation.set(rArmX, 0, rArmZ);
    leftLegRef.current.rotation.set(lLegX, 0, 0);
    rightLegRef.current.rotation.set(rLegX, 0, 0);

    // Piscada natural dos olhos a cada ~3.8s
    if (eyesRef.current) {
      const cycle = t % 3.8;
      const blinking = cycle > 3.66 && cycle < 3.78;
      eyesRef.current.scale.y = blinking ? 0.12 : 1;
    }

    // Aureola flutuante
    if (haloRef.current) {
      haloRef.current.position.y = 0.63 + Math.sin(t * 3.5) * 0.03;
    }
  });

  function handleClick(e: ThreeEvent<MouseEvent>) {
    if (!onClick) return;
    e.stopPropagation();
    onClick();
  }

  return (
    <group
      ref={rootRef}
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
      <group ref={bodyRef}>
        {/* ================= CABECA CHIBI ================= */}
        <group ref={headRef} position={[0, 1.07, 0]}>
          {/* Cranio principal */}
          <ToonOutlined
            geometry={<sphereGeometry args={[0.43, 28, 28]} />}
            color={cfg.skin}
            gradientMap={gradientMap}
            outline={1.045}
          />

          {/* Orelhas arredondadas */}
          <ToonOutlined
            geometry={<sphereGeometry args={[0.095, 14, 14]} />}
            color={cfg.skin}
            gradientMap={gradientMap}
            position={[-0.41, -0.02, -0.02]}
            outline={1.08}
          />
          <ToonOutlined
            geometry={<sphereGeometry args={[0.095, 14, 14]} />}
            color={cfg.skin}
            gradientMap={gradientMap}
            position={[0.41, -0.02, -0.02]}
            outline={1.08}
          />

          {/* ROSTO */}
          <group position={[0, 0, 0.39]}>
            {/* Bochechas rosadas */}
            <mesh position={[-0.21, -0.075, -0.02]} scale={[1.2, 0.72, 0.35]}>
              <sphereGeometry args={[0.055, 12, 12]} />
              <meshBasicMaterial color="#fb7185" transparent opacity={0.45} />
            </mesh>
            <mesh position={[0.21, -0.075, -0.02]} scale={[1.2, 0.72, 0.35]}>
              <sphereGeometry args={[0.055, 12, 12]} />
              <meshBasicMaterial color="#fb7185" transparent opacity={0.45} />
            </mesh>

            {/* Olhos (piscam no useFrame) */}
            <group ref={eyesRef} position={[0, 0.02, 0.01]}>
              {cfg.mood === 'mood_love' ? (
                <>
                  <mesh position={[-0.145, 0, 0.01]} scale={[1, 1.08, 0.5]}>
                    <sphereGeometry args={[0.072, 14, 14]} />
                    <meshBasicMaterial color="#ec4899" />
                  </mesh>
                  <mesh position={[0.145, 0, 0.01]} scale={[1, 1.08, 0.5]}>
                    <sphereGeometry args={[0.072, 14, 14]} />
                    <meshBasicMaterial color="#ec4899" />
                  </mesh>
                  <mesh position={[-0.125, 0.028, 0.045]}>
                    <sphereGeometry args={[0.022, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  <mesh position={[0.165, 0.028, 0.045]}>
                    <sphereGeometry args={[0.022, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[-0.145, 0, 0.01]} scale={[0.92, 1.15, 0.55]}>
                    <sphereGeometry args={[0.068, 16, 16]} />
                    <meshBasicMaterial color="#11111a" />
                  </mesh>
                  <mesh position={[-0.125, 0.028, 0.046]}>
                    <sphereGeometry args={[0.022, 10, 10]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  <mesh position={[0.145, 0, 0.01]} scale={[0.92, 1.15, 0.55]}>
                    <sphereGeometry args={[0.068, 16, 16]} />
                    <meshBasicMaterial color="#11111a" />
                  </mesh>
                  <mesh position={[0.165, 0.028, 0.046]}>
                    <sphereGeometry args={[0.022, 10, 10]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                </>
              )}
            </group>

            {/* Sobrancelhas */}
            {cfg.mood === 'mood_angry' && (
              <>
                <mesh position={[-0.145, 0.125, 0.03]} rotation={[0, 0, -0.34]}>
                  <boxGeometry args={[0.13, 0.032, 0.02]} />
                  <meshBasicMaterial color="#18181b" />
                </mesh>
                <mesh position={[0.145, 0.125, 0.03]} rotation={[0, 0, 0.34]}>
                  <boxGeometry args={[0.13, 0.032, 0.02]} />
                  <meshBasicMaterial color="#18181b" />
                </mesh>
              </>
            )}
            {cfg.mood === 'mood_cool' && (
              <>
                <mesh position={[-0.145, 0.125, 0.03]} rotation={[0, 0, 0.08]}>
                  <boxGeometry args={[0.12, 0.024, 0.02]} />
                  <meshBasicMaterial color="#18181b" />
                </mesh>
                <mesh position={[0.145, 0.125, 0.03]} rotation={[0, 0, -0.14]}>
                  <boxGeometry args={[0.12, 0.024, 0.02]} />
                  <meshBasicMaterial color="#18181b" />
                </mesh>
              </>
            )}

            {/* Boca */}
            {cfg.mood === 'mood_angry' ? (
              <mesh position={[0, -0.12, 0.02]} rotation={[0, 0, 0]}>
                <torusGeometry args={[0.06, 0.018, 8, 16, Math.PI]} />
                <meshBasicMaterial color="#7f1d1d" />
              </mesh>
            ) : cfg.mood === 'mood_cool' ? (
              <mesh position={[0.02, -0.11, 0.02]} rotation={[0, 0, 0.2]}>
                <capsuleGeometry args={[0.015, 0.09, 4, 8]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
            ) : cfg.mood === 'mood_hype' ? (
              <mesh position={[0, -0.115, 0.02]} scale={[1.1, 0.85, 0.4]}>
                <sphereGeometry args={[0.068, 14, 14]} />
                <meshBasicMaterial color="#be123c" />
              </mesh>
            ) : (
              <mesh position={[0, -0.1, 0.015]} rotation={[0, 0, Math.PI]}>
                <torusGeometry args={[0.072, 0.019, 8, 18, Math.PI]} />
                <meshBasicMaterial color="#18181b" />
              </mesh>
            )}
          </group>

          {/* ================= CABELOS ESCULPIDOS (SEM BUG DE CLIPPING) ================= */}
          {cfg.hair === 'hair_default' && (
            <group>
              {/* Touca traseira/topo envolvendo bem o cranio */}
              <ToonOutlined
                geometry={<sphereGeometry args={[0.455, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.56]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.03, -0.025]}
                outline={1.04}
              />
              {/* Franja frontal suave */}
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.085, 0.22, 6, 12]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[-0.14, 0.25, 0.34]}
                rotation={[0.25, 0.1, 1.15]}
                outline={1.06}
              />
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.085, 0.24, 6, 12]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0.12, 0.26, 0.35]}
                rotation={[0.22, -0.1, -1.22]}
                outline={1.06}
              />
            </group>
          )}

          {cfg.hair === 'hair_spiky' && (
            <group>
              {/* Base bem ajustada ao cranio */}
              <ToonOutlined
                geometry={<sphereGeometry args={[0.455, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.54]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.025, -0.025]}
                outline={1.04}
              />
              {/* Mechas espetadas fundidas no topo */}
              <ToonOutlined
                geometry={<coneGeometry args={[0.16, 0.34, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.49, 0.06]}
                rotation={[0.26, 0, 0]}
                outline={1.06}
              />
              <ToonOutlined
                geometry={<coneGeometry args={[0.14, 0.3, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[-0.22, 0.43, 0.02]}
                rotation={[0.18, 0, 0.48]}
                outline={1.06}
              />
              <ToonOutlined
                geometry={<coneGeometry args={[0.14, 0.3, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0.22, 0.43, 0.02]}
                rotation={[0.18, 0, -0.48]}
                outline={1.06}
              />
              <ToonOutlined
                geometry={<coneGeometry args={[0.14, 0.28, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.42, -0.22]}
                rotation={[-0.55, 0, 0]}
                outline={1.06}
              />
              {/* Franja central anime */}
              <ToonOutlined
                geometry={<coneGeometry args={[0.1, 0.22, 8]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.24, 0.41]}
                rotation={[2.75, 0, 0]}
                outline={1.06}
              />
            </group>
          )}

          {cfg.hair === 'hair_bob' && (
            <group>
              <ToonOutlined
                geometry={<sphereGeometry args={[0.46, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.6]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.03, -0.025]}
                outline={1.04}
              />
              {/* Laterais arredondadas do bob */}
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.12, 0.28, 8, 12]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[-0.38, -0.06, 0.04]}
                rotation={[0, 0, 0.08]}
                outline={1.05}
              />
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.12, 0.28, 8, 12]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0.38, -0.06, 0.04]}
                rotation={[0, 0, -0.08]}
                outline={1.05}
              />
              {/* Volume traseiro */}
              <ToonOutlined
                geometry={<cylinderGeometry args={[0.42, 0.46, 0.34, 20, 1, false, Math.PI * 0.65, Math.PI * 1.7]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, -0.1, -0.04]}
                outline={1.04}
              />
              {/* Franja reta */}
              <ToonOutlined
                geometry={<boxGeometry args={[0.48, 0.14, 0.14]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.23, 0.36]}
                outline={1.05}
              />
            </group>
          )}

          {cfg.hair === 'hair_mohawk' && (
            <group>
              {/* Base raspada escura */}
              <mesh position={[0, 0.02, -0.015]}>
                <sphereGeometry args={[0.44, 22, 22, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
                <meshToonMaterial color="#1f1f29" gradientMap={gradientMap} />
              </mesh>
              {/* Crista punk curvada ao longo do cranio */}
              {[
                { z: 0.2, y: 0.46, rotX: 0.42, h: 0.26 },
                { z: 0.04, y: 0.52, rotX: 0.1, h: 0.32 },
                { z: -0.14, y: 0.48, rotX: -0.3, h: 0.3 },
                { z: -0.3, y: 0.36, rotX: -0.78, h: 0.25 },
              ].map((seg, i) => (
                <ToonOutlined
                  key={i}
                  geometry={<boxGeometry args={[0.13, seg.h, 0.19]} />}
                  color={hairColor}
                  gradientMap={gradientMap}
                  position={[0, seg.y, seg.z]}
                  rotation={[seg.rotX, 0, 0]}
                  outline={1.06}
                />
              ))}
            </group>
          )}

          {cfg.hair === 'hair_bun' && (
            <group>
              <ToonOutlined
                geometry={<sphereGeometry args={[0.455, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.56]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0, 0.03, -0.025]}
                outline={1.04}
              />
              {/* Coques duplos com elastico */}
              {[-0.36, 0.36].map((x, idx) => (
                <group key={idx} position={[x, 0.37, -0.06]}>
                  <ToonOutlined
                    geometry={<sphereGeometry args={[0.165, 16, 16]} />}
                    color={hairColor}
                    gradientMap={gradientMap}
                    outline={1.06}
                  />
                  <mesh position={[x > 0 ? -0.08 : 0.08, -0.06, 0]} rotation={[0, 0, x > 0 ? -0.7 : 0.7]}>
                    <torusGeometry args={[0.12, 0.025, 8, 16]} />
                    <meshBasicMaterial color="#f59e0b" />
                  </mesh>
                </group>
              ))}
              {/* Franja dividida */}
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.075, 0.18, 6, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[-0.14, 0.25, 0.35]}
                rotation={[0.2, 0.15, 0.85]}
                outline={1.06}
              />
              <ToonOutlined
                geometry={<capsuleGeometry args={[0.075, 0.18, 6, 10]} />}
                color={hairColor}
                gradientMap={gradientMap}
                position={[0.14, 0.25, 0.35]}
                rotation={[0.2, -0.15, -0.85]}
                outline={1.06}
              />
            </group>
          )}

          {/* ================= ACESSORIOS ================= */}
          {cfg.accessory === 'acc_headphones' && (
            <group>
              <ToonOutlined
                geometry={<torusGeometry args={[0.47, 0.042, 10, 28, Math.PI]} />}
                color="#7c3aed"
                gradientMap={gradientMap}
                position={[0, 0.05, 0]}
                outline={1.08}
              />
              {[-0.46, 0.46].map((x, i) => (
                <group key={i} position={[x, 0.0, 0]}>
                  <ToonOutlined
                    geometry={<cylinderGeometry args={[0.135, 0.135, 0.095, 18]} />}
                    color="#18181b"
                    gradientMap={gradientMap}
                    rotation={[0, 0, Math.PI / 2]}
                    outline={1.08}
                  />
                  <mesh position={[x > 0 ? 0.05 : -0.05, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                    <ringGeometry args={[0.05, 0.085, 16]} />
                    <meshBasicMaterial color="#22d3ee" side={THREE.DoubleSide} />
                  </mesh>
                </group>
              ))}
            </group>
          )}

          {cfg.accessory === 'acc_glasses' && (
            <group position={[0, 0.025, 0.445]}>
              <mesh position={[-0.15, 0, 0]}>
                <boxGeometry args={[0.21, 0.125, 0.035]} />
                <meshBasicMaterial color="#09090b" />
              </mesh>
              <mesh position={[0.15, 0, 0]}>
                <boxGeometry args={[0.21, 0.125, 0.035]} />
                <meshBasicMaterial color="#09090b" />
              </mesh>
              {/* Reflexo na lente */}
              <mesh position={[-0.19, 0.02, 0.02]} rotation={[0, 0, 0.45]}>
                <boxGeometry args={[0.022, 0.08, 0.01]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
              </mesh>
              <mesh position={[0.11, 0.02, 0.02]} rotation={[0, 0, 0.45]}>
                <boxGeometry args={[0.022, 0.08, 0.01]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
              </mesh>
              <mesh position={[0, 0.02, 0]}>
                <boxGeometry args={[0.1, 0.028, 0.025]} />
                <meshBasicMaterial color="#d4d4d8" />
              </mesh>
            </group>
          )}

          {cfg.accessory === 'acc_crown' && (
            <group position={[0, 0.51, 0]}>
              <ToonOutlined
                geometry={<cylinderGeometry args={[0.24, 0.18, 0.18, 6]} />}
                color="#f59e0b"
                gradientMap={gradientMap}
                outline={1.07}
              />
              <mesh position={[0, 0.01, 0.19]}>
                <sphereGeometry args={[0.038, 10, 10]} />
                <meshBasicMaterial color="#ef4444" />
              </mesh>
            </group>
          )}

          {cfg.accessory === 'acc_halo' && (
            <mesh ref={haloRef} position={[0, 0.63, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.27, 0.032, 12, 28]} />
              <meshBasicMaterial color="#fde047" />
            </mesh>
          )}
        </group>

        {/* ================= TRONCO + ROUPA DETALHADA ================= */}
        <group position={[0, 0.45, 0]}>
          {/* Pescoco suave */}
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.11, 0.13, 0.12, 14]} />
            <meshToonMaterial color={cfg.skin} gradientMap={gradientMap} />
          </mesh>

          {/* Torso arredondado principal */}
          <ToonOutlined
            geometry={<cylinderGeometry args={[0.22, 0.275, 0.46, 20]} />}
            color={outfit.primary}
            gradientMap={gradientMap}
            position={[0, -0.02, 0]}
            outline={1.055}
          />
          {/* Base arredondada do quadril */}
          <mesh position={[0, -0.25, 0]}>
            <sphereGeometry args={[0.27, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5]} />
            <meshToonMaterial color={outfit.pants} gradientMap={gradientMap} />
          </mesh>

          {/* Detalhes especificos por Roupa (sem outline para zero Z-fighting) */}
          {cfg.outfit === 'outfit_default' && (
            <>
              <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.15, 0.03, 8, 18]} />
                <meshToonMaterial color={outfit.secondary} gradientMap={gradientMap} />
              </mesh>
              <mesh position={[0, 0.02, 0.245]}>
                <boxGeometry args={[0.24, 0.07, 0.03]} />
                <meshToonMaterial color={outfit.trim} gradientMap={gradientMap} />
              </mesh>
            </>
          )}

          {cfg.outfit === 'outfit_hoodie' && (
            <>
              {/* Capuz caido atras da gola */}
              <ToonOutlined
                geometry={<torusGeometry args={[0.21, 0.075, 10, 20]} />}
                color={outfit.secondary}
                gradientMap={gradientMap}
                position={[0, 0.19, -0.03]}
                rotation={[Math.PI / 2 + 0.25, 0, 0]}
                outline={1.06}
              />
              {/* Bolso canguru frontal limpo */}
              <mesh position={[0, -0.11, 0.255]}>
                <boxGeometry args={[0.28, 0.13, 0.04]} />
                <meshToonMaterial color={outfit.secondary} gradientMap={gradientMap} />
              </mesh>
              {/* Cordoes */}
              <mesh position={[-0.06, 0.07, 0.238]}>
                <cylinderGeometry args={[0.012, 0.012, 0.16, 6]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
              <mesh position={[0.06, 0.07, 0.238]}>
                <cylinderGeometry args={[0.012, 0.012, 0.16, 6]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
            </>
          )}

          {cfg.outfit === 'outfit_cyber' && (
            <>
              {/* Gola alta tech */}
              <ToonOutlined
                geometry={<cylinderGeometry args={[0.21, 0.22, 0.1, 18]} />}
                color={outfit.secondary}
                gradientMap={gradientMap}
                position={[0, 0.22, 0]}
                outline={1.06}
              />
              {/* Faixas neon */}
              <mesh position={[-0.08, 0.01, 0.245]} rotation={[0, 0, 0.12]}>
                <boxGeometry args={[0.035, 0.36, 0.025]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
              <mesh position={[0.08, 0.01, 0.245]} rotation={[0, 0, -0.12]}>
                <boxGeometry args={[0.035, 0.36, 0.025]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
            </>
          )}

          {cfg.outfit === 'outfit_suit' && (
            <>
              {/* Camisa branca + gravata */}
              <mesh position={[0, 0.06, 0.235]}>
                <boxGeometry args={[0.14, 0.26, 0.03]} />
                <meshToonMaterial color={outfit.secondary} gradientMap={gradientMap} />
              </mesh>
              <mesh position={[0, 0.03, 0.256]}>
                <boxGeometry args={[0.045, 0.22, 0.02]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
            </>
          )}

          {cfg.outfit === 'outfit_crimson' && (
            <>
              {/* Ombreiras de armadura */}
              <ToonOutlined
                geometry={<sphereGeometry args={[0.12, 12, 12]} />}
                color={outfit.primary}
                gradientMap={gradientMap}
                position={[-0.27, 0.14, 0]}
                outline={1.07}
              />
              <ToonOutlined
                geometry={<sphereGeometry args={[0.12, 12, 12]} />}
                color={outfit.primary}
                gradientMap={gradientMap}
                position={[0.27, 0.14, 0]}
                outline={1.07}
              />
              {/* Cinto e emblema dourado */}
              <mesh position={[0, -0.14, 0]}>
                <cylinderGeometry args={[0.275, 0.28, 0.07, 18]} />
                <meshToonMaterial color={outfit.secondary} gradientMap={gradientMap} />
              </mesh>
              <mesh position={[0, -0.14, 0.275]}>
                <boxGeometry args={[0.09, 0.08, 0.03]} />
                <meshBasicMaterial color={outfit.trim} />
              </mesh>
            </>
          )}
        </group>

        {/* ================= BRACO ESQUERDO (PIVO NO OMBRO) ================= */}
        <group ref={leftArmRef} position={[-0.275, 0.56, 0]}>
          <ToonOutlined
            geometry={<sphereGeometry args={[0.088, 12, 12]} />}
            color={outfit.primary}
            gradientMap={gradientMap}
            outline={1.06}
          />
          <ToonOutlined
            geometry={<capsuleGeometry args={[0.076, 0.17, 6, 12]} />}
            color={outfit.primary}
            gradientMap={gradientMap}
            position={[0, -0.13, 0]}
            outline={1.06}
          />
          <ToonOutlined
            geometry={<sphereGeometry args={[0.082, 12, 12]} />}
            color={cfg.skin}
            gradientMap={gradientMap}
            position={[0, -0.27, 0]}
            outline={1.07}
          />
        </group>

        {/* ================= BRACO DIREITO (PIVO NO OMBRO) ================= */}
        <group ref={rightArmRef} position={[0.275, 0.56, 0]}>
          <ToonOutlined
            geometry={<sphereGeometry args={[0.088, 12, 12]} />}
            color={outfit.primary}
            gradientMap={gradientMap}
            outline={1.06}
          />
          <ToonOutlined
            geometry={<capsuleGeometry args={[0.076, 0.17, 6, 12]} />}
            color={outfit.primary}
            gradientMap={gradientMap}
            position={[0, -0.13, 0]}
            outline={1.06}
          />
          <ToonOutlined
            geometry={<sphereGeometry args={[0.082, 12, 12]} />}
            color={cfg.skin}
            gradientMap={gradientMap}
            position={[0, -0.27, 0]}
            outline={1.07}
          />
        </group>

        {/* ================= PERNAS + TENIS COM SOLA BRANCA ================= */}
        <group ref={leftLegRef} position={[-0.125, 0.22, 0]}>
          <ToonOutlined
            geometry={<capsuleGeometry args={[0.085, 0.12, 6, 12]} />}
            color={outfit.pants}
            gradientMap={gradientMap}
            position={[0, -0.09, 0]}
            outline={1.06}
          />
          {/* Tenis */}
          <ToonOutlined
            geometry={<boxGeometry args={[0.16, 0.08, 0.23]} />}
            color={outfit.shoe}
            gradientMap={gradientMap}
            position={[0, -0.18, 0.04]}
            outline={1.06}
          />
          <mesh position={[0, -0.225, 0.04]}>
            <boxGeometry args={[0.17, 0.028, 0.24]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
        </group>

        <group ref={rightLegRef} position={[0.125, 0.22, 0]}>
          <ToonOutlined
            geometry={<capsuleGeometry args={[0.085, 0.12, 6, 12]} />}
            color={outfit.pants}
            gradientMap={gradientMap}
            position={[0, -0.09, 0]}
            outline={1.06}
          />
          {/* Tenis */}
          <ToonOutlined
            geometry={<boxGeometry args={[0.16, 0.08, 0.23]} />}
            color={outfit.shoe}
            gradientMap={gradientMap}
            position={[0, -0.18, 0.04]}
            outline={1.06}
          />
          <mesh position={[0, -0.225, 0.04]}>
            <boxGeometry args={[0.17, 0.028, 0.24]} />
            <meshBasicMaterial color="#f8fafc" />
          </mesh>
        </group>
      </group>
    </group>
  );
}
