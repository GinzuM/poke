'use client';

import React from 'react';

/**
 * Simulacao animada de bots demonstrando a mecanica de cada minigame,
 * exibida na cutscene de tutorial (10s) no lugar de texto explicativo.
 * Tudo em SVG + CSS keyframes: leve no celular, sem timers/RAF proprios
 * (as animacoes sao CSS puras e morrem junto com o componente).
 */

const SIM_CSS = `
.pp-sim * { transform-box: fill-box; }
@keyframes pp-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes pp-runbob { 0%,100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
@keyframes pp-move { 0%,100% { transform: translate(0,0); } 50% { transform: translate(var(--dx,40px), var(--dy,0px)); } }
@keyframes pp-move-hold { 0% { transform: translate(0,0); } 38%,62% { transform: translate(var(--dx,40px), var(--dy,0px)); } 100% { transform: translate(0,0); } }
@keyframes pp-jump { 0%,100% { transform: translateY(0); } 30% { transform: translateY(var(--h,-34px)); } 55% { transform: translateY(0); } }
@keyframes pp-hop-x { 0% { transform: translate(0,0); } 25% { transform: translate(calc(var(--dx,60px)*0.5), -30px); } 50%,100% { transform: translate(var(--dx,60px),0); } }
@keyframes pp-fall { 0%,55% { transform: translateY(0) rotate(0deg); opacity: 1; } 80%,100% { transform: translateY(90px) rotate(35deg); opacity: 0; } }
@keyframes pp-pop { 0%,100% { transform: scale(0); opacity: 0; } 12%,70% { transform: scale(1); opacity: 1; } 85% { transform: scale(1.25); opacity: 0; } }
@keyframes pp-popstay { 0% { transform: scale(0); opacity: 0; } 15%,100% { transform: scale(1); opacity: 1; } }
@keyframes pp-fade { 0%,100% { opacity: 0; } 15%,80% { opacity: 1; } }
@keyframes pp-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes pp-shake { 0%,100% { transform: translateX(0) rotate(0deg); } 25% { transform: translateX(-3px) rotate(-4deg); } 75% { transform: translateX(3px) rotate(4deg); } }
@keyframes pp-squash { 0%,100% { transform: scale(1,1); } 50% { transform: scale(1.15,0.8); } }
@keyframes pp-note-fall { 0% { transform: translateY(-130px); opacity: 0; } 12% { opacity: 1; } 82% { transform: translateY(0); opacity: 1; } 92%,100% { transform: translateY(6px) scale(1.5); opacity: 0; } }
@keyframes pp-pad-flash { 0%,72%,100% { opacity: 0.35; } 82%,90% { opacity: 1; } }
@keyframes pp-block-drop { 0%,45% { transform: translateY(-150px); opacity: 0; } 55% { opacity: 1; } 78%,92% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(0); opacity: 0; } }
@keyframes pp-shadow-grow { 0%,45% { transform: scale(0.3); opacity: 0.25; } 78%,92% { transform: scale(1); opacity: 0.65; } 100% { transform: scale(1); opacity: 0; } }
@keyframes pp-tracer { 0%,100% { opacity: 0; } 8%,20% { opacity: 1; } 30% { opacity: 0; } }
@keyframes pp-score-rise { 0%,55% { transform: translateY(0); opacity: 0; } 68% { opacity: 1; } 100% { transform: translateY(-26px); opacity: 0; } }
@keyframes pp-tile-sink { 0%,60% { transform: translateY(0); opacity: 1; } 85%,100% { transform: translateY(46px); opacity: 0; } }
@keyframes pp-tile-vanish { 0%,45% { opacity: 1; transform: translateY(0); } 65%,100% { opacity: 0; transform: translateY(14px); } }
@keyframes pp-shrink { 0%,100% { transform: scale(1); } 50% { transform: scale(0.72); } }
@keyframes pp-ground-scroll { from { transform: translateX(0); } to { transform: translateX(-80px); } }
@keyframes pp-dash-lines { 0%,100% { opacity: 0; transform: translateX(10px); } 45%,60% { opacity: 0.9; transform: translateX(-14px); } }
@keyframes pp-arm-hit { 0%,100% { transform: rotate(0deg); } 50% { transform: rotate(-38deg); } }
@keyframes pp-arm-aim { 0%,100% { transform: rotate(-12deg); } 50% { transform: rotate(14deg); } }
@keyframes pp-light-on { 0%,48% { opacity: 1; } 52%,100% { opacity: 0.18; } }
@keyframes pp-light-off { 0%,48% { opacity: 0.18; } 52%,100% { opacity: 1; } }
@keyframes pp-advance-freeze { 0% { transform: translateX(0); } 46% { transform: translateX(var(--dx,110px)); } 54%,86% { transform: translateX(var(--dx,110px)); } 100% { transform: translateX(0); } }
@keyframes pp-freeze-shake { 0%,50%,90%,100% { transform: translateX(0); } 60%,80% { transform: translateX(1.5px); } 70% { transform: translateX(-1.5px); } }
@keyframes pp-pass-bomb { 0%,18% { transform: translate(0,0); } 30%,48% { transform: translate(var(--dx,90px),-16px); } 60%,78% { transform: translate(calc(var(--dx,90px)*2),0); } 92%,100% { transform: translate(0,0); } }
@keyframes pp-fuse { 0%,100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.7); opacity: 0.6; } }
@keyframes pp-lid-open { 0%,40% { transform: scaleY(1); } 55%,100% { transform: scaleY(0.12); } }
@keyframes pp-reveal { 0%,45% { transform: scale(0) translateY(8px); opacity: 0; } 62%,100% { transform: scale(1) translateY(0); opacity: 1; } }
@keyframes pp-panel-crack { 0%,50% { transform: translateY(0) rotate(0deg); opacity: 1; } 75%,100% { transform: translateY(70px) rotate(24deg); opacity: 0; } }
@keyframes pp-safe-green { 0%,55% { fill: #7dd3fc; } 70%,100% { fill: #34d399; } }
@keyframes pp-trail-draw { 0% { stroke-dashoffset: 100; } 80%,100% { stroke-dashoffset: 0; } }
@keyframes pp-area-fill { 0%,55% { transform: scale(0.15); opacity: 0.25; } 78%,100% { transform: scale(1); opacity: 0.75; } }
@keyframes pp-command { 0%,100% { opacity: 0; transform: scale(0.6); } 8%,28% { opacity: 1; transform: scale(1); } 36% { opacity: 0; transform: scale(0.6); } }
@keyframes pp-obey-jump { 0%,30%,100% { transform: translateY(0); } 42% { transform: translateY(-30px); } 55% { transform: translateY(0); } }
@keyframes pp-obey-move { 0%,58%,100% { transform: translateX(0); } 72%,88% { transform: translateX(var(--dx,54px)); } }
@keyframes pp-crown-steal { 0%,42% { transform: translate(0,-6px) rotate(-6deg); opacity: 1; } 55%,88% { transform: translate(var(--dx,96px),-6px) rotate(6deg); opacity: 1; } 96%,100% { transform: translate(0,-6px); opacity: 0; } }
@keyframes pp-bar-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes pp-heart-lose { 0%,62% { opacity: 1; transform: scale(1); } 78%,100% { opacity: 0.25; transform: scale(0.8); } }
@keyframes pp-dodge { 0%,100% { transform: translateX(0); } 30% { transform: translateX(-52px); } 62% { transform: translateX(46px); } }
@keyframes pp-turbo { 0%,55% { transform: translateX(0); } 75%,100% { transform: translateX(120px); } }
`;

type AnimStyle = React.CSSProperties;

function anim(name: string, dur: number, delay = 0, vars?: Record<string, string>): AnimStyle {
  return {
    animation: `${name} ${dur}s ease-in-out ${delay}s infinite`,
    transformOrigin: 'center',
    ...(vars as React.CSSProperties),
  };
}

const SKIN = '#ffd9b3';

/** Bonequinho chibi: cabeca grande, corpinho colorido, bracinhos. */
function Bot({
  x,
  y,
  s = 1,
  color,
  flip = false,
  style,
  arm = 'down',
  crown = false,
  scared = false,
}: {
  x: number;
  y: number;
  s?: number;
  color: string;
  flip?: boolean;
  style?: AnimStyle;
  arm?: 'down' | 'aim' | 'up' | 'hit';
  crown?: boolean;
  scared?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g style={style}>
        {/* pes */}
        <ellipse cx={-7} cy={16} rx={6} ry={3.4} fill="#1f1b33" />
        <ellipse cx={7} cy={16} rx={6} ry={3.4} fill="#1f1b33" />
        {/* corpo */}
        <rect x={-11} y={-4} width={22} height={20} rx={9} fill={color} stroke="#14102a" strokeWidth={2} />
        {/* braco de tras */}
        <path d="M-10 2 Q-18 8 -16 14" stroke={color} strokeWidth={6} strokeLinecap="round" fill="none" />
        {/* cabeca */}
        <circle cx={0} cy={-18} r={14} fill={SKIN} stroke="#14102a" strokeWidth={2} />
        <path d="M-14 -20 A14 14 0 0 1 14 -20 L14 -24 A14 10 0 0 0 -14 -24 Z" fill={color} />
        <circle cx={-5} cy={-17} r={2.1} fill="#14102a" />
        <circle cx={5} cy={-17} r={2.1} fill="#14102a" />
        {scared ? (
          <ellipse cx={0} cy={-9} rx={3} ry={3.8} fill="#14102a" />
        ) : (
          <path d="M-4 -10 Q0 -6.5 4 -10" stroke="#14102a" strokeWidth={1.8} strokeLinecap="round" fill="none" />
        )}
        <circle cx={-9.5} cy={-12} r={2.6} fill="#fda4af" opacity={0.8} />
        <circle cx={9.5} cy={-12} r={2.6} fill="#fda4af" opacity={0.8} />
        {crown && (
          <path d="M-9 -31 L-9 -40 L-4 -34 L0 -42 L4 -34 L9 -40 L9 -31 Z" fill="#fbbf24" stroke="#92400e" strokeWidth={1.6} />
        )}
        {/* braco da frente */}
        {arm === 'aim' && (
          <g style={anim('pp-arm-aim', 1.6)}>
            <path d="M10 1 L24 -4" stroke={color} strokeWidth={6} strokeLinecap="round" />
            <rect x={22} y={-9} width={13} height={7} rx={2.5} fill="#475569" stroke="#14102a" strokeWidth={1.6} />
            <circle cx={35} cy={-5.5} r={2.4} fill="#f59e0b" />
          </g>
        )}
        {arm === 'up' && <path d="M10 0 Q19 -8 17 -17" stroke={color} strokeWidth={6} strokeLinecap="round" fill="none" />}
        {arm === 'hit' && (
          <g style={anim('pp-arm-hit', 0.55)}>
            <path d="M10 1 L22 10" stroke={color} strokeWidth={6} strokeLinecap="round" />
            <circle cx={23} cy={11} r={4.6} fill={SKIN} stroke="#14102a" strokeWidth={1.6} />
          </g>
        )}
        {arm === 'down' && <path d="M10 2 Q18 8 16 14" stroke={color} strokeWidth={6} strokeLinecap="round" fill="none" />}
      </g>
    </g>
  );
}

function Stars() {
  return (
    <g fill="#c4b5fd">
      {[
        [34, 30], [90, 18], [180, 26], [268, 16], [352, 34], [318, 62], [52, 70], [140, 48],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.6 : 2.3} opacity={0.55} style={anim('pp-fade', 2.4, i * 0.3)} />
      ))}
    </g>
  );
}

function ScorePop({ x, y, text, color = '#fbbf24', delay = 0, dur = 2.4 }: { x: number; y: number; text: string; color?: string; delay?: number; dur?: number }) {
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={17} fontWeight={900} fill={color} stroke="#14102a" strokeWidth={0.7} style={anim('pp-score-rise', dur, delay)}>
      {text}
    </text>
  );
}

function Target({ x, y, r = 17, gold = false, delay = 0, dur = 2.4 }: { x: number; y: number; r?: number; gold?: boolean; delay?: number; dur?: number }) {
  const c = gold ? '#f59e0b' : '#38bdf8';
  return (
    <g transform={`translate(${x} ${y})`}>
      <g style={anim('pp-pop', dur, delay)}>
        <circle r={r} fill="#f8fafc" stroke="#14102a" strokeWidth={2.4} />
        <circle r={r * 0.68} fill={c} />
        <circle r={r * 0.36} fill="#f8fafc" />
        <circle r={r * 0.16} fill="#ef4444" />
      </g>
    </g>
  );
}

function Bomb({ x, y, s = 1, style }: { x: number; y: number; s?: number; style?: AnimStyle }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g style={style}>
        <circle r={13} fill="#26213f" stroke="#0b0918" strokeWidth={2.4} />
        <rect x={-4} y={-19} width={8} height={7} rx={2} fill="#64748b" />
        <path d="M0 -19 Q7 -27 13 -25" stroke="#b45309" strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <g style={anim('pp-fuse', 0.4)}>
          <path d="M13 -29 L15 -23 L19 -27 L16 -21 L21 -22 L15 -18 L17 -13 L13 -18 L10 -13 L11 -19 L6 -20 L11 -23 L8 -28 L12 -24 Z" fill="#fbbf24" />
        </g>
        <circle cx={-4.5} cy={-4} r={3.4} fill="#ffffff" opacity={0.35} />
      </g>
    </g>
  );
}

function Hearts({ x, y, loseLast = true }: { x: number; y: number; loseLast?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${i * 24} 0)`}>
          <path
            d="M0 5 C-8 -4 -16 3 0 13 C16 3 8 -4 0 5 Z"
            fill="#f43f5e"
            stroke="#881337"
            strokeWidth={1.4}
            style={loseLast && i === 2 ? anim('pp-heart-lose', 3.2) : undefined}
          />
        </g>
      ))}
    </g>
  );
}

/* ------------------------------- Cenas ------------------------------- */

const SCENES: Record<string, () => React.ReactNode> = {
  tiro_ao_alvo: () => (
    <>
      <rect x={196} y={26} width={184} height={150} rx={14} fill="#1e1b3d" stroke="#7c3aed" strokeWidth={2.4} />
      <Target x={248} y={66} delay={0} />
      <Target x={322} y={52} r={15} gold delay={0.8} />
      <Target x={288} y={126} delay={1.6} />
      <g transform="translate(352 128)">
        <g style={anim('pp-pop', 2.4, 0.4)}>
          <Bomb x={0} y={0} s={1.05} />
          <path d="M-15 -15 L15 15 M15 -15 L-15 15" stroke="#ef4444" strokeWidth={4.4} strokeLinecap="round" />
        </g>
      </g>
      {/* tracantes */}
      <line x1={96} y1={168} x2={248} y2={66} stroke="#fde68a" strokeWidth={3} strokeDasharray="7 6" style={anim('pp-tracer', 2.4, 0.55)} />
      <line x1={96} y1={164} x2={322} y2={52} stroke="#fde68a" strokeWidth={3} strokeDasharray="7 6" style={anim('pp-tracer', 2.4, 1.35)} />
      <line x1={96} y1={172} x2={288} y2={126} stroke="#fde68a" strokeWidth={3} strokeDasharray="7 6" style={anim('pp-tracer', 2.4, 2.15)} />
      <ellipse cx={70} cy={216} rx={62} ry={11} fill="#241d4d" />
      <Bot x={62} y={182} s={1.25} color="#8b5cf6" arm="aim" style={anim('pp-bob', 1.2)} />
      <ScorePop x={248} y={44} text="+10" delay={0.35} />
      <ScorePop x={322} y={32} text="+25" delay={1.15} />
      <text x={352} y={168} textAnchor="middle" fontSize={13} fontWeight={900} fill="#f87171">não atire!</text>
    </>
  ),

  sumo_arena: () => (
    <>
      <g transform="translate(200 158)">
        <g style={anim('pp-shrink', 4)}>
          <ellipse rx={148} ry={52} fill="#312e81" stroke="#a78bfa" strokeWidth={3} />
          <ellipse rx={104} ry={35} fill="#3b3485" stroke="#f59e0b" strokeWidth={2.4} strokeDasharray="8 7" />
        </g>
      </g>
      <Bot x={158} y={138} s={1.2} color="#ef4444" arm="up" style={anim('pp-move', 2, 0, { '--dx': '34px' })} />
      <g style={anim('pp-fall', 4)}>
        <Bot x={252} y={138} s={1.2} color="#38bdf8" flip scared style={anim('pp-shake', 0.5)} />
      </g>
      <path d="M196 112 l7 -12 M210 118 l12 -8 M188 124 l-4 -13" stroke="#fbbf24" strokeWidth={3.4} strokeLinecap="round" style={anim('pp-fade', 2)} />
      <ScorePop x={158} y={88} text="empurra!" color="#fca5a5" dur={4} />
    </>
  ),

  piso_quebradico: () => (
    <>
      {[0, 1, 2, 3, 4].map((col) =>
        [0, 1].map((row) => {
          const gone = (col === 1 && row === 0) || (col === 3 && row === 1);
          return (
            <rect
              key={`${col}-${row}`}
              x={52 + col * 62}
              y={128 + row * 44}
              width={54}
              height={36}
              rx={8}
              fill={gone ? '#120e28' : row ? '#4c1d95' : '#5b21b6'}
              stroke={gone ? '#312e81' : '#a78bfa'}
              strokeWidth={2.2}
              strokeDasharray={gone ? '5 5' : undefined}
              style={col === 2 && row === 0 ? anim('pp-tile-vanish', 3.2) : undefined}
            />
          );
        })
      )}
      <g style={anim('pp-hop-x', 3.2, 0, { '--dx': '124px' })}>
        <Bot x={86} y={104} s={1.15} color="#10b981" arm="up" style={anim('pp-runbob', 0.45)} />
      </g>
      <g style={anim('pp-fall', 3.2, 0.4)}>
        <Bot x={330} y={150} s={1.05} color="#f59e0b" scared />
      </g>
      <text x={200} y={52} textAnchor="middle" fontSize={16} fontWeight={900} fill="#c4b5fd">o chão some!</text>
    </>
  ),

  batata_quente: () => (
    <>
      <ellipse cx={200} cy={208} rx={160} ry={16} fill="#241d4d" />
      <Bot x={104} y={150} s={1.2} color="#ef4444" style={anim('pp-runbob', 0.4)} />
      <Bot x={200} y={138} s={1.2} color="#38bdf8" style={anim('pp-runbob', 0.4, 0.15)} />
      <Bot x={296} y={150} s={1.2} color="#10b981" flip style={anim('pp-runbob', 0.4, 0.3)} />
      <g style={anim('pp-pass-bomb', 3.6, 0, { '--dx': '96px' })}>
        <Bomb x={104} y={104} s={1.15} style={anim('pp-shake', 0.35)} />
      </g>
      <text x={200} y={48} textAnchor="middle" fontSize={17} fontWeight={900} fill="#fca5a5">passa a bomba!</text>
      <path d="M132 92 Q164 66 196 88 M228 88 Q260 66 292 92" stroke="#fbbf24" strokeWidth={3} fill="none" strokeDasharray="6 6" style={anim('pp-fade', 1.8)} />
    </>
  ),

  chao_cores: () => (
    <>
      <g transform="translate(200 44)">
        <circle r={21} fill="#14102a" stroke="#a78bfa" strokeWidth={2.6} />
        <circle r={13} fill="#ef4444" style={anim('pp-fuse', 0.8)} />
      </g>
      <text x={200} y={84} textAnchor="middle" fontSize={14} fontWeight={900} fill="#fca5a5">corre pro vermelho!</text>
      {[
        { x: 52, c: '#ef4444', sink: false },
        { x: 130, c: '#38bdf8', sink: true },
        { x: 208, c: '#f59e0b', sink: true },
        { x: 286, c: '#10b981', sink: true },
      ].map((t, i) => (
        <rect key={i} x={t.x} y={168} width={70} height={42} rx={9} fill={t.c} stroke="#14102a" strokeWidth={2.4} opacity={0.92} style={t.sink ? anim('pp-tile-sink', 4, 0.2) : undefined} />
      ))}
      <g style={anim('pp-move-hold', 4, 0, { '--dx': '-118px' })}>
        <Bot x={206} y={138} s={1.15} color="#8b5cf6" style={anim('pp-runbob', 0.4)} />
      </g>
      <Bot x={64} y={138} s={1.15} color="#ec4899" arm="up" style={anim('pp-jump', 1.1, 2.2, { '--h': '-22px' })} />
      <g style={anim('pp-fall', 4, 0.2)}>
        <Bot x={322} y={138} s={1.1} color="#64748b" scared />
      </g>
    </>
  ),

  barra_giratoria: () => (
    <>
      <ellipse cx={200} cy={186} rx={156} ry={34} fill="#312e81" stroke="#a78bfa" strokeWidth={3} />
      <Hearts x={52} y={36} />
      <g transform="translate(200 168)">
        <g style={{ animation: 'pp-bar-spin 2.6s linear infinite', transformOrigin: 'center' }}>
          <rect x={-142} y={-7} width={284} height={14} rx={7} fill="#f43f5e" stroke="#881337" strokeWidth={2.4} />
          <circle cx={-142} cy={0} r={11} fill="#fbbf24" stroke="#92400e" strokeWidth={2} />
          <circle cx={142} cy={0} r={11} fill="#fbbf24" stroke="#92400e" strokeWidth={2} />
        </g>
        <circle r={13} fill="#475569" stroke="#14102a" strokeWidth={2.4} />
      </g>
      <Bot x={104} y={146} s={1.2} color="#38bdf8" arm="up" style={anim('pp-jump', 1.3, 0.15, { '--h': '-44px' })} />
      <Bot x={298} y={146} s={1.2} color="#f59e0b" flip arm="up" style={anim('pp-jump', 1.3, 0.8, { '--h': '-44px' })} />
      <text x={200} y={44} textAnchor="middle" fontSize={16} fontWeight={900} fill="#fda4af">pula a barra!</text>
    </>
  ),

  corrida_coroa: () => (
    <>
      <ellipse cx={200} cy={196} rx={158} ry={30} fill="#312e81" stroke="#a78bfa" strokeWidth={3} />
      <Bot x={128} y={150} s={1.25} color="#8b5cf6" arm="up" style={anim('pp-runbob', 0.45)} />
      <g style={anim('pp-move-hold', 3.6, 0, { '--dx': '-72px' })}>
        <Bot x={292} y={150} s={1.25} color="#ef4444" flip style={anim('pp-runbob', 0.35)} />
      </g>
      <g style={anim('pp-crown-steal', 3.6, 0, { '--dx': '96px' })}>
        <path transform="translate(128 104)" d="M-15 8 L-15 -8 L-6 1 L0 -12 L6 1 L15 -8 L15 8 Z" fill="#fbbf24" stroke="#92400e" strokeWidth={2.2} />
      </g>
      <ScorePop x={128} y={72} text="+1 +1 +1" dur={3.6} />
      <path d="M330 132 h-34 M338 148 h-40 M330 164 h-34" stroke="#fca5a5" strokeWidth={3.4} strokeLinecap="round" style={anim('pp-dash-lines', 3.6)} />
      <text x={200} y={42} textAnchor="middle" fontSize={16} fontWeight={900} fill="#fde68a">segure a coroa!</text>
    </>
  ),

  batatinha_frita: () => (
    <>
      {/* boneca no fundo */}
      <g transform="translate(352 92)">
        <circle r={24} fill={SKIN} stroke="#14102a" strokeWidth={2.4} />
        <path d="M-24 -6 A24 24 0 0 1 24 -6 L24 -14 A24 16 0 0 0 -24 -14 Z" fill="#78350f" />
        <circle cx={-8} cy={0} r={3} fill="#14102a" />
        <circle cx={8} cy={0} r={3} fill="#14102a" />
        <path d="M-6 10 Q0 15 6 10" stroke="#14102a" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        <rect x={-15} y={24} width={30} height={34} rx={10} fill="#f59e0b" stroke="#14102a" strokeWidth={2.2} />
      </g>
      {/* semaforo */}
      <g transform="translate(52 58)">
        <rect x={-17} y={-34} width={34} height={68} rx={12} fill="#14102a" stroke="#a78bfa" strokeWidth={2.4} />
        <circle cy={-17} r={10} fill="#ef4444" style={anim('pp-light-off', 4)} />
        <circle cy={17} r={10} fill="#22c55e" style={anim('pp-light-on', 4)} />
      </g>
      <line x1={316} y1={150} x2={316} y2={216} stroke="#fbbf24" strokeWidth={4} strokeDasharray="8 6" />
      <text x={316} y={140} textAnchor="middle" fontSize={12} fontWeight={900} fill="#fde68a">chegada</text>
      <rect x={24} y={212} width={352} height={8} rx={4} fill="#312e81" />
      {[0, 1, 2].map((i) => (
        <g key={i} style={anim('pp-advance-freeze', 4, i * 0.12, { '--dx': `${150 - i * 26}px` })}>
          <Bot
            x={74 + i * 8}
            y={168 + i * 22}
            s={1.05 - i * 0.08}
            color={['#38bdf8', '#ec4899', '#10b981'][i]}
            style={anim('pp-freeze-shake', 4, i * 0.12)}
          />
        </g>
      ))}
      <text x={186} y={44} textAnchor="middle" fontSize={16} fontWeight={900} fill="#86efac">verde: corre! vermelho: congela!</text>
    </>
  ),

  corrida_obstaculos: () => (
    <>
      <g style={{ animation: 'pp-ground-scroll 0.7s linear infinite' }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <rect key={i} x={i * 80 - 40} y={204} width={44} height={10} rx={5} fill="#4c1d95" />
        ))}
      </g>
      <rect x={0} y={196} width={400} height={6} fill="#7c3aed" />
      {/* barreiras */}
      {[150, 292].map((x, i) => (
        <g key={i} transform={`translate(${x} 168)`}>
          <rect x={-26} y={0} width={52} height={12} rx={5} fill="#f8fafc" stroke="#14102a" strokeWidth={2} />
          <rect x={-26} y={0} width={13} height={12} fill="#ef4444" />
          <rect x={0} y={0} width={13} height={12} fill="#ef4444" />
          <rect x={-20} y={12} width={7} height={18} fill="#475569" />
          <rect x={13} y={12} width={7} height={18} fill="#475569" />
        </g>
      ))}
      {/* pad turbo */}
      <g transform="translate(226 196)">
        <ellipse rx={30} ry={8} fill="#38bdf8" style={anim('pp-pad-flash', 1.4)} />
        <path d="M-14 -2 l10 -7 M-2 -2 l10 -7 M10 -2 l10 -7" stroke="#e0f2fe" strokeWidth={3.4} strokeLinecap="round" />
      </g>
      <g style={anim('pp-hop-x', 2.8, 0, { '--dx': '142px' })}>
        <Bot x={64} y={162} s={1.2} color="#f59e0b" arm="up" style={anim('pp-runbob', 0.35)} />
      </g>
      <Bot x={330} y={162} s={1.1} color="#38bdf8" style={anim('pp-jump', 1.4, 0.5, { '--h': '-40px' })} />
      <path d="M96 138 h-36 M104 156 h-44 M96 174 h-36" stroke="#fde68a" strokeWidth={3.6} strokeLinecap="round" style={anim('pp-dash-lines', 2.8)} />
      <text x={200} y={46} textAnchor="middle" fontSize={16} fontWeight={900} fill="#fde68a">pula e usa o turbo!</text>
    </>
  ),

  traco_continuo: () => {
    const star =
      'M200 44 L228 108 L296 112 L244 154 L262 220 L200 184 L138 220 L156 154 L104 112 L172 108 Z';
    return (
      <>
        <path d={star} fill="none" stroke="#475569" strokeWidth={7} strokeDasharray="3 12" strokeLinecap="round" opacity={0.8} />
        <path
          d={star}
          fill="none"
          stroke="#fbbf24"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          strokeDasharray={100}
          style={anim('pp-trail-draw', 5)}
        />
        <g>
          <circle r={13} fill="#8b5cf6" stroke="#14102a" strokeWidth={2.4} />
          <circle cy={-4} r={6.4} fill={SKIN} />
          <circle cx={-7} cy={9} r={4} fill="#14102a" />
          <circle cx={7} cy={9} r={4} fill="#14102a" />
          <animateMotion dur="5s" repeatCount="indefinite" path={star} />
        </g>
        <text x={200} y={30} textAnchor="middle" fontSize={15} fontWeight={900} fill="#fde68a">contorne o desenho!</text>
      </>
    );
  },

  dominar_areas: () => (
    <>
      <rect x={62} y={52} width={276} height={158} rx={14} fill="#1e1b3d" stroke="#7c3aed" strokeWidth={2.6} />
      <rect x={62} y={52} width={110} height={158} rx={14} fill="#8b5cf6" opacity={0.55} />
      <rect x={228} y={52} width={110} height={158} rx={14} fill="#0ea5e9" opacity={0.4} />
      {/* area sendo fechada */}
      <g transform="translate(172 131)">
        <rect x={-52} y={-58} width={104} height={116} rx={12} fill="#a78bfa" style={anim('pp-area-fill', 4)} />
      </g>
      <path d="M172 73 H224 V189 H172" fill="none" stroke="#fbbf24" strokeWidth={5} strokeLinecap="round" strokeDasharray="9 7" style={anim('pp-fade', 4)} />
      <g style={anim('pp-move', 4, 0, { '--dx': '52px', '--dy': '58px' })}>
        <Bot x={172} y={86} s={1.05} color="#8b5cf6" style={anim('pp-runbob', 0.4)} />
      </g>
      <Bot x={292} y={150} s={1.05} color="#38bdf8" flip style={anim('pp-move', 3, 0, { '--dx': '-30px' })} />
      <ScorePop x={172} y={60} text="área dominada!" color="#c4b5fd" dur={4} />
    </>
  ),

  tambor_ritmico: () => {
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#38bdf8'];
    return (
      <>
        {colors.map((c, lane) => {
          const x = 118 + lane * 56;
          return (
            <g key={lane}>
              <rect x={x - 24} y={30} width={48} height={158} rx={12} fill="#1e1b3d" stroke={c} strokeWidth={2} opacity={0.95} />
              {[0, 1].map((n) => (
                <g key={n} transform={`translate(${x} 176)`}>
                  <g style={anim('pp-note-fall', 1.9, lane * 0.42 + n * 0.95)}>
                    <ellipse rx={17} ry={12} fill={c} stroke="#14102a" strokeWidth={2.2} />
                    <ellipse cy={-3} rx={9} ry={5.4} fill="#ffffff" opacity={0.45} />
                  </g>
                </g>
              ))}
              <g transform={`translate(${x} 192)`}>
                <ellipse rx={23} ry={13} fill={c} style={anim('pp-pad-flash', 1.9, lane * 0.42)} />
                <ellipse rx={23} ry={13} fill="none" stroke="#f8fafc" strokeWidth={2.4} />
              </g>
            </g>
          );
        })}
        <Bot x={52} y={168} s={1.2} color="#ec4899" arm="hit" style={anim('pp-bob', 0.55)} />
        <Bot x={352} y={168} s={1.2} color="#8b5cf6" flip arm="hit" style={anim('pp-bob', 0.55, 0.28)} />
        <ScorePop x={200} y={34} text="PERFEITO! 12x" color="#6ee7b7" dur={1.9} />
      </>
    );
  },

  tabuleiro_envenenado: () => (
    <>
      {[0, 1, 2, 3].map((col) =>
        [0, 1].map((row) => {
          const x = 84 + col * 62;
          const y = 86 + row * 62;
          const isStar = col === 1 && row === 0;
          const isPoison = col === 3 && row === 1;
          return (
            <g key={`${col}-${row}`} transform={`translate(${x} ${y})`}>
              <rect x={-27} y={-27} width={54} height={54} rx={12} fill="#241d4d" stroke="#7c3aed" strokeWidth={2.2} />
              {isStar && (
                <path d="M0 -17 L5 -5 L18 -5 L8 3 L11 16 L0 8 L-11 16 L-8 3 L-18 -5 L-5 -5 Z" fill="#fbbf24" stroke="#92400e" strokeWidth={1.8} style={anim('pp-reveal', 3.6)} />
              )}
              {isPoison && (
                <g style={anim('pp-reveal', 3.6, 0.5)}>
                  <circle cy={-4} r={13} fill="#e2e8f0" stroke="#14102a" strokeWidth={2} />
                  <circle cx={-5} cy={-6} r={3.4} fill="#14102a" />
                  <circle cx={5} cy={-6} r={3.4} fill="#14102a" />
                  <rect x={-7} y={6} width={14} height={8} rx={3} fill="#e2e8f0" stroke="#14102a" strokeWidth={1.8} />
                  <path d="M-16 18 L16 -14 M16 18 L-16 -14" stroke="#a3e635" strokeWidth={3.4} strokeLinecap="round" opacity={0.75} />
                </g>
              )}
              <g style={isStar || isPoison ? { ...anim('pp-lid-open', 3.6, isPoison ? 0.5 : 0), transformOrigin: '50% 0%' } : undefined}>
                <rect x={-27} y={-27} width={54} height={54} rx={12} fill="#5b21b6" stroke="#c4b5fd" strokeWidth={2.2} />
                <text y={8} textAnchor="middle" fontSize={24} fontWeight={900} fill="#ede9fe">?</text>
              </g>
            </g>
          );
        })
      )}
      <Bot x={44} y={196} s={1.1} color="#f59e0b" arm="up" style={anim('pp-bob', 0.8)} />
      <ScorePop x={146} y={48} text="+pontos!" dur={3.6} />
      <text x={330} y={206} textAnchor="middle" fontSize={13} fontWeight={900} fill="#a3e635">veneno elimina!</text>
    </>
  ),

  ponte_vidro: () => (
    <>
      <rect x={0} y={206} width={400} height={34} fill="#0b0918" />
      <path d="M0 214 Q50 204 100 214 T200 214 T300 214 T400 214" stroke="#312e81" strokeWidth={4} fill="none" />
      {[0, 1, 2, 3].map((i) => {
        const x = 78 + i * 76;
        const safeTop = i % 2 === 0;
        return (
          <g key={i}>
            <rect x={x - 30} y={92} width={60} height={34} rx={8} stroke="#14102a" strokeWidth={2.2} style={safeTop ? { animation: 'pp-safe-green 4s ease-in-out infinite' } : anim('pp-panel-crack', 4, 0.6)} fill="#7dd3fc" opacity={0.9} />
            <rect x={x - 30} y={140} width={60} height={34} rx={8} stroke="#14102a" strokeWidth={2.2} style={!safeTop ? { animation: 'pp-safe-green 4s ease-in-out infinite' } : undefined} fill="#7dd3fc" opacity={0.9} />
            <path d={`M${x - 18} 100 l14 10 M${x + 4} 98 l10 12`} stroke="#e0f2fe" strokeWidth={2.4} opacity={0.8} />
          </g>
        );
      })}
      <g style={anim('pp-hop-x', 4, 0, { '--dx': '228px' })}>
        <Bot x={78} y={66} s={1.1} color="#10b981" arm="up" style={anim('pp-runbob', 0.45)} />
      </g>
      <g style={anim('pp-fall', 4, 0.6)}>
        <Bot x={154} y={66} s={1.05} color="#ef4444" scared />
      </g>
      <text x={200} y={36} textAnchor="middle" fontSize={15} fontWeight={900} fill="#bae6fd">escolha o vidro certo!</text>
      <text x={306} y={196} textAnchor="middle" fontSize={12} fontWeight={900} fill="#6ee7b7">seguro fica verde</text>
    </>
  ),

  mestre_mandou: () => (
    <>
      <rect x={158} y={150} width={84} height={52} rx={10} fill="#4c1d95" stroke="#a78bfa" strokeWidth={2.4} />
      <Bot x={200} y={116} s={1.3} color="#f59e0b" crown arm="up" style={anim('pp-bob', 0.9)} />
      {/* baloes de comando */}
      <g transform="translate(200 44)">
        <rect x={-52} y={-24} width={104} height={42} rx={16} fill="#f8fafc" stroke="#14102a" strokeWidth={2.4} />
        <path d="M-8 18 L0 32 L10 18 Z" fill="#f8fafc" stroke="#14102a" strokeWidth={2} />
        <text y={6} textAnchor="middle" fontSize={17} fontWeight={900} fill="#7c3aed" style={anim('pp-command', 6, 0)}>PULA!</text>
        <text y={6} textAnchor="middle" fontSize={15} fontWeight={900} fill="#0284c7" style={anim('pp-command', 6, 2)}>PRO AZUL!</text>
        <text y={6} textAnchor="middle" fontSize={15} fontWeight={900} fill="#dc2626" style={anim('pp-command', 6, 4)}>CONGELA!</text>
      </g>
      <rect x={256} y={192} width={104} height={30} rx={9} fill="#38bdf8" opacity={0.85} />
      <rect x={40} y={192} width={104} height={30} rx={9} fill="#ef4444" opacity={0.7} />
      <g style={anim('pp-obey-jump', 6)}>
        <Bot x={92} y={164} s={1.15} color="#ec4899" arm="up" />
      </g>
      <g style={anim('pp-obey-move', 6, 0, { '--dx': '64px' })}>
        <Bot x={238} y={164} s={1.15} color="#10b981" flip style={anim('pp-runbob', 0.4)} />
      </g>
      <Hearts x={48} y={40} />
    </>
  ),

  chuva_blocos: () => (
    <>
      <path d="M0 216 Q40 202 80 216 T160 216 T240 216 T320 216 T400 216 V240 H0 Z" fill="#ea580c" />
      <path d="M0 224 Q60 214 120 224 T240 224 T360 224" stroke="#fbbf24" strokeWidth={4} fill="none" opacity={0.8} />
      <ellipse cx={200} cy={196} rx={150} ry={26} fill="#312e81" stroke="#a78bfa" strokeWidth={3} />
      <Hearts x={52} y={34} />
      {[
        { x: 110, delay: 0 },
        { x: 238, delay: 0.9 },
        { x: 322, delay: 1.8 },
      ].map((b, i) => (
        <g key={i}>
          <ellipse cx={b.x} cy={192} rx={30} ry={9} fill="#000000" style={anim('pp-shadow-grow', 2.7, b.delay)} />
          <g transform={`translate(${b.x} 160)`}>
            <g style={anim('pp-block-drop', 2.7, b.delay)}>
              <rect x={-27} y={-27} width={54} height={54} rx={9} fill="#78716c" stroke="#292524" strokeWidth={3} />
              <path d="M-27 -9 H27 M-9 -27 V27 M12 -27 V-9" stroke="#44403c" strokeWidth={3} />
            </g>
          </g>
        </g>
      ))}
      <Bot x={176} y={160} s={1.2} color="#38bdf8" arm="up" style={anim('pp-dodge', 2.7)} />
      <text x={238} y={44} textAnchor="middle" fontSize={16} fontWeight={900} fill="#fdba74">desvia das sombras!</text>
    </>
  ),
};

export function BotSimulation({ minigameId }: { minigameId: string }) {
  const scene = SCENES[minigameId];
  return (
    <svg
      viewBox="0 0 400 240"
      className="pp-sim w-full h-full"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Simulação de bots jogando"
    >
      <style>{SIM_CSS}</style>
      <defs>
        <radialGradient id="pp-sim-bg" cx="50%" cy="36%" r="80%">
          <stop offset="0%" stopColor="#2e1065" />
          <stop offset="62%" stopColor="#171233" />
          <stop offset="100%" stopColor="#0b0918" />
        </radialGradient>
      </defs>
      <rect width={400} height={240} fill="url(#pp-sim-bg)" />
      <Stars />
      {scene ? (
        scene()
      ) : (
        <>
          <ellipse cx={200} cy={202} rx={150} ry={24} fill="#312e81" stroke="#a78bfa" strokeWidth={3} />
          <Bot x={140} y={160} s={1.25} color="#8b5cf6" arm="up" style={anim('pp-jump', 1.1)} />
          <Bot x={262} y={160} s={1.25} color="#f59e0b" flip arm="up" style={anim('pp-jump', 1.1, 0.4)} />
          <ScorePop x={200} y={80} text="⭐" dur={2.2} />
        </>
      )}
    </svg>
  );
}

export const BOT_SIMULATION_IDS = Object.keys(SCENES);
