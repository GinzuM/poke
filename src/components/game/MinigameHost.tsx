'use client';

import React, { useEffect, useState } from 'react';
import { MinigameProps } from '@/types/minigame';
import { getMinigameTutorial } from '@/lib/minigameTutorials';
import {
  COUNTDOWN_STEP_MS,
  GO_MS,
  IntroPhase,
  MinigameIntro,
  TUTORIAL_MS,
} from './MinigameIntro';
import { TargetRushMinigame } from './TargetRushMinigame';
import { SumoArenaMinigame } from './minigames/SumoArenaMinigame';
import { FallingFloorMinigame } from './minigames/FallingFloorMinigame';
import { HotPotatoMinigame } from './minigames/HotPotatoMinigame';
import { ColorFloorMinigame } from './minigames/ColorFloorMinigame';
import { SpinningBarMinigame } from './minigames/SpinningBarMinigame';
import { CrownChaseMinigame } from './minigames/CrownChaseMinigame';
import { RedLightGreenLightMinigame } from './minigames/RedLightGreenLightMinigame';
import { ObstacleRaceMinigame } from './minigames/ObstacleRaceMinigame';
import { ContinuousTraceMinigame } from './minigames/ContinuousTraceMinigame';
import { TerritoryPaintMinigame } from './minigames/TerritoryPaintMinigame';
import { RhythmDrumMinigame } from './minigames/RhythmDrumMinigame';
import { PoisonBoardMinigame } from './minigames/PoisonBoardMinigame';
import { GlassBridgeMinigame } from './minigames/GlassBridgeMinigame';
import { SimonSaysMinigame } from './minigames/SimonSaysMinigame';
import { BlockRainMinigame } from './minigames/BlockRainMinigame';

export function MinigameHost(props: MinigameProps) {
  // Cutscene de abertura: simulacao de bots (10s) -> 3... 2... 1... -> GO!!!!
  // O minigame so e montado depois do GO. Como cada jogo comeca seu timer,
  // spawns e sincronizacao ao montar, segurar a montagem aqui garante que
  // ninguem pontua nem se mexe antes, e todos largam juntos: o gatilho de
  // inicio ja vem sincronizado do lobby (status 'playing') e a espera e a
  // mesma em todos os clientes. Sem botao de pular de proposito: pular
  // localmente daria vantagem de largada no multiplayer.
  const [phase, setPhase] = useState<IntroPhase | 'playing'>('tutorial');
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    setPhase('tutorial');
    setCountdown(3);
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(
      setTimeout(() => {
        setPhase('countdown');
        setCountdown(3);
      }, TUTORIAL_MS)
    );
    timers.push(setTimeout(() => setCountdown(2), TUTORIAL_MS + COUNTDOWN_STEP_MS));
    timers.push(setTimeout(() => setCountdown(1), TUTORIAL_MS + COUNTDOWN_STEP_MS * 2));
    timers.push(
      setTimeout(() => setPhase('go'), TUTORIAL_MS + COUNTDOWN_STEP_MS * 3)
    );
    timers.push(
      setTimeout(
        () => setPhase('playing'),
        TUTORIAL_MS + COUNTDOWN_STEP_MS * 3 + GO_MS
      )
    );
    return () => timers.forEach(clearTimeout);
  }, [props.minigameId]);

  if (phase !== 'playing') {
    return (
      <MinigameIntro
        minigameId={props.minigameId}
        tutorial={getMinigameTutorial(props.minigameId)}
        phase={phase}
        countdown={countdown}
      />
    );
  }

  switch (props.minigameId) {
    case 'sumo_arena':
      return <SumoArenaMinigame {...props} />;
    case 'piso_quebradico':
      return <FallingFloorMinigame {...props} />;
    case 'batata_quente':
      return <HotPotatoMinigame {...props} />;
    case 'chao_cores':
      return <ColorFloorMinigame {...props} />;
    case 'barra_giratoria':
      return <SpinningBarMinigame {...props} />;
    case 'corrida_coroa':
      return <CrownChaseMinigame {...props} />;
    case 'batatinha_frita':
      return <RedLightGreenLightMinigame {...props} />;
    case 'corrida_obstaculos':
      return <ObstacleRaceMinigame {...props} />;
    case 'traco_continuo':
      return <ContinuousTraceMinigame {...props} />;
    case 'dominar_areas':
      return <TerritoryPaintMinigame {...props} />;
    case 'tambor_ritmico':
      return <RhythmDrumMinigame {...props} />;
    case 'tabuleiro_envenenado':
      return <PoisonBoardMinigame {...props} />;
    case 'ponte_vidro':
      return <GlassBridgeMinigame {...props} />;
    case 'mestre_mandou':
      return <SimonSaysMinigame {...props} />;
    case 'chuva_blocos':
      return <BlockRainMinigame {...props} />;
    case 'tiro_ao_alvo':
    default:
      return <TargetRushMinigame {...props} />;
  }
}
