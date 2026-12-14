'use client';

import React from 'react';
import { MinigameProps } from '@/types/minigame';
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
