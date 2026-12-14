/**
 * Dados da cutscene de tutorial de cada minigame (nome, emoji e controles
 * por dispositivo). Quem ensina a jogar e a simulacao de bots
 * (BotSimulation); o MinigameIntro mostra so o nome e a linha curta de
 * controles do aparelho do jogador: PC (teclado/mouse) ou celular (toque).
 * O campo objective fica como referencia da mecanica, nao e exibido.
 * Mantenha os ids iguais aos do MinigameHost / catalogo do banco.
 */

export interface MinigameTutorial {
  name: string;
  emoji: string;
  objective: string;
  pcControls: string[];
  mobileControls: string[];
}

const MOVE_PC = '🕹️ WASD ou Setas: mover';
const MOVE_MOBILE = '🕹️ Joystick na tela: mover';

export const MINIGAME_TUTORIALS: Record<string, MinigameTutorial> = {
  tiro_ao_alvo: {
    name: 'Tiro ao Alvo',
    emoji: '🎯',
    objective:
      'Acerte os alvos que voam na parede! Azul vale +10, dourado +25, mas fugir da bomba: ela tira -10.',
    pcControls: ['🖱️ Mouse: mirar', '🔫 Clique ou Espaço: atirar'],
    mobileControls: ['🕹️ Joystick na tela: mirar', '🔫 Botão Atirar: atirar'],
  },
  sumo_arena: {
    name: 'Arena Sumo',
    emoji: '🤼',
    objective:
      'Empurre os rivais pra fora da plataforma que encolhe! Derrubar alguém rende bônus, e o último em pé leva mais.',
    pcControls: [MOVE_PC, '💨 Espaço: dash / empurrar'],
    mobileControls: [MOVE_MOBILE, '💨 Botão Dash: empurrar'],
  },
  piso_quebradico: {
    name: 'Piso Quebradiço',
    emoji: '🕳️',
    objective:
      'O chão some embaixo de quem pisa! Continue se movendo, pule os buracos e seja o último em pé.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular os vãos'],
  },
  batata_quente: {
    name: 'Batata Quente',
    emoji: '💣',
    objective:
      'Alguém está com a bomba e o pavio está queimando! Encoste em outro jogador pra passar a bomba antes de explodir.',
    pcControls: [MOVE_PC, '🏃 Espaço: sprint'],
    mobileControls: [MOVE_MOBILE, '🏃 Botão Sprint: correr mais'],
  },
  chao_cores: {
    name: 'Chão de Cores',
    emoji: '🎨',
    objective:
      'Olhe a cor anunciada e corra pra ela! Quando o resto do chão cair, quem estiver na cor errada está fora.',
    pcControls: [MOVE_PC, '👊 Espaço: empurrão leve'],
    mobileControls: [MOVE_MOBILE, '👊 Botão Empurrar: empurrar rival'],
  },
  barra_giratoria: {
    name: 'Barra Giratória',
    emoji: '🌀',
    objective:
      'Duas barras giram e aceleram sem parar! Pule na hora certa: você tem 3 vidas.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular as barras'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular as barras'],
  },
  corrida_coroa: {
    name: 'Corrida da Coroa',
    emoji: '👑',
    objective:
      'Pegue a coroa no centro e segure o máximo que der pra pontuar! Encoste no rei pra roubar a coroa dele.',
    pcControls: [MOVE_PC, '💨 Espaço: dash pra roubar'],
    mobileControls: [MOVE_MOBILE, '💨 Botão Dash: roubar a coroa'],
  },
  batatinha_frita: {
    name: 'Batatinha Frita 1, 2, 3',
    emoji: '🚦',
    objective:
      'Corra até a linha de chegada no verde, mas congele no vermelho! Se mexer no vermelho, volta pra largada.',
    pcControls: ['🕹️ WASD ou Setas: avançar (pare no vermelho!)'],
    mobileControls: ['🕹️ Joystick na tela: avançar (pare no vermelho!)'],
  },
  corrida_obstaculos: {
    name: 'Corrida de Obstáculos',
    emoji: '🏃',
    objective:
      'Corra até a chegada pulando as barreiras e desviando dos blocos! Os pads azuis dão turbo.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular', '💨 Shift ou E: dash'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular', '💨 Botão Dash: dash'],
  },
  traco_continuo: {
    name: 'Traço Contínuo',
    emoji: '✏️',
    objective:
      'Seu carrinho nunca para! Guie a direção pra contornar o desenho do chão com a maior precisão possível.',
    pcControls: ['🕹️ WASD ou Setas: guiar o carrinho'],
    mobileControls: ['🕹️ Joystick na tela: guiar o carrinho'],
  },
  dominar_areas: {
    name: 'Dominar Áreas',
    emoji: '🗺️',
    objective:
      'Saia do seu território deixando um rastro e volte pra fechar e dominar a área! Corte o rastro dos rivais pra derrubar eles.',
    pcControls: ['🕹️ WASD ou Setas: mudar de direção'],
    mobileControls: ['🕹️ Joystick na tela: mudar de direção'],
  },
  tambor_ritmico: {
    name: 'Tambor Rítmico',
    emoji: '🥁',
    objective:
      'As notas descem em 4 pistas: acerte cada tambor quando a nota chegar nele, no ritmo, pra montar combo!',
    pcControls: ['🎹 Teclas D, F, J e K: tocar os 4 tambores'],
    mobileControls: ['👆 Toque nos 4 tambores na parte de baixo da tela'],
  },
  tabuleiro_envenenado: {
    name: 'Tabuleiro Envenenado',
    emoji: '☠️',
    objective:
      'Escolha uma tampa em segredo a cada rodada: tampa segura pontua, mas algumas escondem veneno e eliminam!',
    pcControls: ['🖱️ Clique numa tampa ou nos números do painel pra escolher'],
    mobileControls: ['👆 Toque numa tampa ou nos números do painel pra escolher'],
  },
  ponte_vidro: {
    name: 'Ponte de Vidro',
    emoji: '🌉',
    objective:
      'Atravesse a ponte escolhendo o vidro certo de cada par! O errado quebra e você volta pra largada. Vidro seguro fica verde pra todos.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular entre os vidros'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular entre os vidros'],
  },
  mestre_mandou: {
    name: 'Mestre Mandou',
    emoji: '📣',
    objective:
      'Obedeça as ordens do Mestre antes do tempo acabar: vá pra cor, fique no centro, pule ou congele! Errar custa uma vida.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular'],
  },
  chuva_blocos: {
    name: 'Chuva de Blocos',
    emoji: '☄️',
    objective:
      'Blocos despencam sobre a plataforma que encolhe sobre a lava! Desvie das sombras: você tem 3 vidas.',
    pcControls: [MOVE_PC, '🦘 Espaço: pular'],
    mobileControls: [MOVE_MOBILE, '🦘 Botão Pular: pular'],
  },
};

export function getMinigameTutorial(minigameId: string): MinigameTutorial {
  return (
    MINIGAME_TUTORIALS[minigameId] || {
      name: 'Minigame',
      emoji: '🎮',
      objective: 'Faça o máximo de pontos antes do tempo acabar!',
      pcControls: [MOVE_PC, '⭐ Espaço: ação'],
      mobileControls: [MOVE_MOBILE, '⭐ Botão de ação na tela'],
    }
  );
}
