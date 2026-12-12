// Camada de input unificada (PC Teclado/Mouse + Celular Touch).
// Mutavel fora do React state para leitura a 60 FPS no useFrame do Three.js.
export interface UnifiedInputState {
  moveX: number; // -1 a 1
  moveY: number; // -1 a 1
  actionA: boolean; // Atirar / Pular
  actionB: boolean; // Acao secundaria / Dash
  pointerNDCX: number | null; // Mira direta por mouse/toque no canvas (-1 a 1)
  pointerNDCY: number | null;
}

export const inputState: UnifiedInputState = {
  moveX: 0,
  moveY: 0,
  actionA: false,
  actionB: false,
  pointerNDCX: null,
  pointerNDCY: null,
};

export function resetInputState() {
  inputState.moveX = 0;
  inputState.moveY = 0;
  inputState.actionA = false;
  inputState.actionB = false;
  inputState.pointerNDCX = null;
  inputState.pointerNDCY = null;
}

// Normaliza vetor para evitar velocidade diagonal > 1 ou manipulacao
export function clampMoveVector(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    return { x: x / mag, y: y / mag };
  }
  return { x, y };
}
