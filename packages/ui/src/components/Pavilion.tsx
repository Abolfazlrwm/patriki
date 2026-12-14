import type { ReactNode } from 'react';

/** Original flat-print emblems; no system glyphs or downloaded game artwork. */
export type Shelf = 'board' | 'strategy' | 'cards' | 'arcade' | 'puzzle' | 'party';
const groups: Readonly<Record<Shelf, readonly string[]>> = {
  board: ['connect-four', 'tic-tac-toe', 'backgammon', 'ludo', 'dominoes', 'mancala'],
  strategy: ['chess', 'checkers', 'reversi', 'gomoku', 'go', 'hex', 'quoridor', 'battleship'],
  cards: ['hearts', 'crazy-eights', 'klondike', 'freecell'],
  arcade: ['breakout', 'snake', 'tron'],
  puzzle: ['sudoku', 'minesweeper', 'merge-2048', 'mastermind', 'memory-match'],
  party: ['hangman', 'nim', 'rock-paper-scissors', 'dots-and-boxes'],
};
export function shelfFor(id: string): Shelf {
  for (const [shelf, ids] of Object.entries(groups)) if (ids.includes(id)) return shelf as Shelf;
  return 'board';
}
const a = 'var(--art-light, #fff1d2)',
  b = 'var(--art-pop, #ffcb6f)';
const dot = (x: number, y: number, r: number, fill = a) => (
  <circle key={`${x}:${y}`} cx={x} cy={y} r={r} fill={fill} />
);
const tile = (x: number, y: number, w: number, h: number, fill = a) => (
  <rect key={`${x}:${y}`} x={x} y={y} width={w} height={h} rx="2.5" fill={fill} />
);
const line = (d: string, color = a, width = 3) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
const medal = (d: string, fill = a) => <path d={d} fill={fill} />;
const smallGrid = (n: number, gap: number, size: number) =>
  Array.from({ length: n * n }, (_, i) =>
    tile(7 + (i % n) * gap, 7 + Math.floor(i / n) * gap, size, size, i % 3 === 1 ? b : a),
  );
function Glyph({ id }: { id: string }) {
  switch (id) {
    case 'connect-four':
      return (
        <>
          {[0, 1, 2].map((row) =>
            [0, 1, 2, 3].map((col) => dot(6 + col * 9, 10 + row * 9, 3.5, row === 2 || col === 2 ? b : a)),
          )}
        </>
      );
    case 'tic-tac-toe':
      return (
        <>
          {line('M5 8l9 9m0-9l-9 9')}
          {line('M21 29l10-10m-10 0l10 10', b)}
          {line('M17 34V5M4 20h31', a, 1)}
          <circle cx="25" cy="11" r="5" fill="none" stroke={b} strokeWidth="3" />
        </>
      );
    case 'chess':
      return (
        <>
          {medal('M8 32l3-8 9-6-8 2-4-4 7-8 4-1 1-5 5 5q10 8 7 25z')}
          {line('M11 35h22', b, 3)}
          {dot(18, 12, 1.7, 'var(--art-base)')}
        </>
      );
    case 'checkers':
      return (
        <>
          {[0, 1, 2].map((i) => (
            <ellipse
              key={i}
              cx={14 + i * 5}
              cy={27 - i * 7}
              rx="11"
              ry="5.5"
              fill={i === 2 ? b : a}
              stroke="var(--art-base)"
              strokeWidth="1.8"
            />
          ))}
          {line('M20 11l3 3 3-4', 'var(--art-base)', 1.8)}
        </>
      );
    case 'reversi':
      return (
        <>
          {dot(12, 13, 7)}
          {dot(27, 25, 8, b)}
          <ellipse cx="26" cy="10" rx="3" ry="7" transform="rotate(28 26 10)" fill={b} />
          {line('M7 25q2 6 10 7', a, 2)}
        </>
      );
    case 'gomoku':
    case 'go':
      return (
        <>
          {line('M8 4v31m8-31v31m8-31v31m8-31v31M4 8h31M4 16h31M4 24h31M4 32h31', a, 1)}
          {(id === 'go'
            ? [
                [8, 16],
                [16, 16],
                [16, 24],
                [24, 8],
                [24, 16],
              ]
            : [
                [8, 8],
                [16, 16],
                [24, 24],
                [32, 32],
              ]
          ).map(([x, y], i) => dot(x ?? 0, y ?? 0, 4, id === 'go' && i > 2 ? a : b))}
        </>
      );
    case 'backgammon':
      return (
        <>
          {medal('M4 5h9L9 29zM14 5h9l-5 23zM24 5h9l-5 23z')}
          {dot(12, 31, 5, b)}
          {dot(23, 31, 5, b)}
        </>
      );
    case 'battleship':
      return (
        <>
          {medal('M3 22h32l-7 8H10z')}
          {tile(13, 15, 12, 7, b)}
          {line('M19 15V5l8 4-8 2', b, 2)}
          {line('M3 34q4-4 8 0t8 0t8 0t8 0', a, 2)}
        </>
      );
    case 'hex':
      return (
        <>
          {[
            [12, 12],
            [25, 19],
            [12, 27],
          ].map(([x = 0, y = 0], i) => (
            <path key={i} d={`M${x} ${y - 7}l6 3.5v7l-6 3.5-6-3.5v-7z`} fill={i === 1 ? b : a} />
          ))}
        </>
      );
    case 'quoridor':
      return (
        <>
          {line('M7 6v20h10m4 6V15h11M16 6h10', a, 4)}
          {dot(7, 34, 3.5, b)}
          {dot(29, 24, 4, b)}
        </>
      );
    case 'ludo':
      return (
        <>
          {line('M7 29h15V12h10', a, 3)}
          {dot(7, 26, 5, b)}
          {dot(32, 9, 5)}
          {tile(12, 3, 9, 9, b)}
          {dot(16, 7, 1.7, 'var(--art-base)')}
        </>
      );
    case 'mancala':
      return (
        <>
          {line('M3 19q4 18 10 0m3 0q4 18 10 0m3 0q3 14 6 0', a, 2.8)}
          {[7, 13, 19, 25, 31].map((x, i) => dot(x, 8 + (i % 2) * 6, 3, b))}
        </>
      );
    case 'dominoes':
      return (
        <g transform="rotate(-23 20 20)">
          {tile(10, 3, 19, 34)}
          {line('M12 20h15', 'var(--art-base)', 1.5)}
          {[
            [15, 9],
            [23, 15],
            [16, 25],
            [23, 25],
            [16, 31],
            [23, 31],
          ].map(([x = 0, y = 0]) => dot(x, y, 2, 'var(--art-base)'))}
        </g>
      );
    case 'hearts':
      return (
        <>
          {medal('M20 33C10 26 2 19 5 11q5-9 15 0 10-9 15 0c3 8-5 15-15 22z', b)}
          {line('M9 14q1-4 5-3', a, 2)}
        </>
      );
    case 'crazy-eights':
      return (
        <g transform="rotate(14 20 20)">
          {tile(9, 3, 22, 34)}
          <ellipse cx="20" cy="14" rx="5" ry="5" fill="none" stroke="var(--art-base)" strokeWidth="3" />
          <ellipse cx="20" cy="25" rx="6" ry="6" fill="none" stroke="var(--art-base)" strokeWidth="3" />
        </g>
      );
    case 'klondike':
      return (
        <>
          {tile(4, 11, 15, 23, b)}
          {tile(13, 7, 15, 23)}
          {tile(22, 3, 14, 23, b)}
          {medal('M29 8l4 6-4 6-4-6z', 'var(--art-base)')}
        </>
      );
    case 'freecell':
      return (
        <>
          {[3, 12, 21, 30].map((x) => tile(x, 4, 7, 11))}
          {[5, 14, 23].map((x) => tile(x, 20, 10, 15, b))}
          {line('M10 18h18', a, 1)}
        </>
      );
    case 'breakout':
      return (
        <>
          {[4, 15, 26].map((x) => tile(x, 6, 9, 5))}
          {[4, 15].map((x) => tile(x, 13, 9, 5, b))}
          {dot(26, 21, 3, b)}
          {line('M25 24l-5 6', b, 2)}
          {tile(9, 32, 19, 4)}
        </>
      );
    case 'snake':
      return (
        <>
          {line('M5 29h12V16h9V9h7', a, 6)}
          {dot(32, 8, 2, 'var(--art-base)')}
          {dot(7, 11, 4, b)}
        </>
      );
    case 'tron':
      return (
        <>
          {line('M3 29h11V10h13', a, 4)}
          {line('M5 34h18V18h11', b, 4)}
          {tile(25, 7, 9, 6)}
          {tile(29, 15, 8, 6, b)}
        </>
      );
    case 'sudoku':
      return (
        <>
          {smallGrid(3, 9, 7)}
          {line('M9 19l3 2m7-11v3m7 14h3', 'var(--art-base)', 2)}
        </>
      );
    case 'minesweeper':
      return (
        <>
          {line('M9 31V6l19 5-19 7')}
          {dot(27, 28, 6, b)}
          {line('M27 18v4m-9 6h4m11 0h4m-10 5v4', b, 2)}
        </>
      );
    case 'merge-2048':
      return (
        <>
          {tile(3, 7, 13, 13)}
          {tile(22, 7, 13, 13)}
          {tile(12, 24, 15, 13, b)}
          {line('M8 22l4 4m18-4l-3 4', b, 2)}
        </>
      );
    case 'mastermind':
      return (
        <>
          {[7, 15, 23, 31].map((x, i) => dot(x, 13, 3.6, i % 2 ? a : b))}
          {[7, 15, 23, 31].map((x) => dot(x, 24, 3.6, b))}
          {line('M7 32h24', a, 2)}
        </>
      );
    case 'memory-match':
      return (
        <>
          {tile(4, 7, 14, 23)}
          {tile(22, 10, 14, 23, b)}
          {medal('M11 13l3 4-3 4-3-4zM29 17l3 4-3 4-3-4z', 'var(--art-base)')}
        </>
      );
    case 'hangman':
      return (
        <>
          {line('M7 6v26m0-26h18v6', a, 2.8)}
          {dot(25, 17, 5, b)}
          {line('M25 22v8m-5-5l5 2 5-2', b, 2)}
          {line('M4 35h10m3 0h8m3 0h8', a, 2)}
        </>
      );
    case 'dots-and-boxes':
      return (
        <>
          {line('M9 9h20v20H9z', a)}
          {[
            [9, 9],
            [29, 9],
            [9, 29],
            [29, 29],
          ].map(([x = 0, y = 0]) => dot(x, y, 4, b))}
          {tile(15, 15, 8, 8)}
        </>
      );
    case 'nim':
      return <>{[5, 12, 19, 26].map((x, i) => tile(x, 23 - i * 5, 5, 12 + i * 5, i % 2 ? a : b))}</>;
    default:
      return (
        <>
          {medal('M4 28l3-9 8 1 3 8-5 5z')}
          {tile(21, 4, 12, 15, b)}
          {line('M20 32l13-11m-5 12l-6-12', b, 2.5)}
        </>
      );
  }
}
export function GameArt({ id, large = false }: { id: string; large?: boolean }) {
  return (
    <span
      className={large ? 'game-art game-art-large' : 'game-art'}
      data-shelf={shelfFor(id)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" focusable="false">
        <Glyph id={id} />
      </svg>
    </span>
  );
}
export function PavilionMark() {
  return (
    <svg aria-hidden="true" className="pavilion-mark" viewBox="0 0 40 40">
      <rect x="1" y="1" width="38" height="38" rx="12" fill="#173f43" />
      <path d="m8 18 12-10 12 10v12h-8v-8l-4-3-4 3v8H8z" fill="#ffd18c" />
      <circle cx="29" cy="9" r="3" fill="#ed8091" />
    </svg>
  );
}
export function PavilionScene() {
  return (
    <svg className="pavilion-scene" viewBox="0 0 440 258" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#94d7cb" opacity=".32">
        <path d="M28 196a177 177 0 0 1 354 0m-333 0a155 155 0 0 1 310 0m-290 0a134 134 0 0 1 268 0" />
        <path d="M24 218h384M38 225h350" strokeDasharray="3 7" />
      </g>
      <g fill="#ffdb97">
        <path d="m85 49 3 8 8 3-8 3-3 8-3-8-8-3 8-3zM373 106l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" />
        <circle cx="140" cy="30" r="3" />
        <circle cx="345" cy="77" r="2" />
      </g>
      <circle cx="323" cy="46" r="22" fill="#ffca79" />
      <path d="M312 24a22 22 0 0 0 30 25 22 22 0 1 1-30-25z" fill="#f2a453" />
      <path d="m45 192 179-70 165 61-170 65z" fill="#102d3d" />
      <path d="m45 179 179-70 165 61v13l-170 66-174-65z" fill="#377f83" />
      <path d="m45 177 179-70 165 61-170 66z" fill="#e9dfb6" />
      <g fill="#95c4aa">
        {Array.from({ length: 4 }, (_, r) =>
          Array.from(
            { length: 4 },
            (_, c) =>
              (r + c) % 2 === 0 && (
                <path
                  key={`${r}:${c}`}
                  d={`M${45 + 44.75 * c + 41.25 * r} ${177 - 17.5 * c + 15.25 * r} l44.75 -17.5 41.25 15.25 -44.75 17.5z`}
                />
              ),
          ),
        )}
      </g>
      <ellipse cx="200" cy="163" rx="49" ry="12" fill="#456967" opacity=".46" />
      <g stroke="#542d48" strokeWidth="3" strokeLinejoin="round">
        <path d="M167 145q-12 7-22-7m72 8q13 5 19-10" fill="none" strokeWidth="6" strokeLinecap="round" />
        <path d="M185 93q-8-8-7-17l12 7 4-16 8 14 13-7-5 18" fill="#f8bc6c" />
        <path d="M159 127q-1-34 35-39 38-2 45 31 6 30-26 41-43 8-54-33z" fill="#ed7985" />
        <path d="M173 116q6-12 14-13" stroke="#ffe3ce" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M185 151q-2 11-11 11m37-11q3 12 13 11" fill="none" strokeWidth="7" strokeLinecap="round" />
        <path d="M184 125q4-7 8 0m15-1q4-7 8 0m-20 7q7 8 13-1" fill="none" strokeLinecap="round" />
      </g>
      <g stroke="#65472c" strokeWidth="2">
        <ellipse cx="272" cy="175" rx="21" ry="7" fill="#968b67" stroke="none" />
        <path d="M253 168q-1-6 8-9l5-25h10l4 25q9 3 9 9l-2 7h-33z" fill="#ffc77b" />
        <circle cx="271" cy="126" r="13" fill="#ffe4a9" />
        <path d="M262 145h16m-23 22h33" fill="none" />
      </g>
      <g transform="translate(93 161) rotate(-16)">
        <rect width="32" height="28" rx="7" fill="#3d5376" />
        <rect y="-5" width="32" height="27" rx="7" fill="#d0dff6" />
        {[
          [8, 1],
          [24, 1],
          [16, 8],
          [8, 15],
          [24, 15],
        ].map(([x = 0, y = 0]) => (
          <circle key={`${x}:${y}`} cx={x} cy={y} r="2.6" fill="#334567" />
        ))}
      </g>
      <g transform="translate(236 198) rotate(-8)">
        <ellipse rx="14" ry="7" fill="#904960" />
        <ellipse cy="-4" rx="14" ry="7" fill="#ef9cac" />
      </g>
    </svg>
  );
}
const avatarShapes: Readonly<Record<string, ReactNode>> = {
  sun: (
    <>
      {dot(20, 20, 7, b)}
      {line('M20 4v5m0 22v5M4 20h5m22 0h5M8 8l4 4m16 16l4 4M32 8l-4 4M8 32l4-4', a, 2.2)}
    </>
  ),
  moon: (
    <>
      {medal('M25 5A15 15 0 1 0 34 24Q17 24 25 5z', b)}
      {dot(30, 11, 2)}
    </>
  ),
  star: medal('m20 4 4 10 11 2-8 8 2 11-9-5-10 5 2-11-8-8 11-2z', b),
  leaf: (
    <>
      {medal('M7 31Q2 8 32 6q0 26-25 25z', b)}
      {line('M9 29l16-16m-7 8v-7m0 7h7', 'var(--art-base)', 2)}
    </>
  ),
};
export function Medallion({ kind = 'sun' }: { kind?: string }) {
  return (
    <span
      className="medallion"
      data-shelf={
        kind === 'moon' ? 'strategy' : kind === 'leaf' ? 'board' : kind === 'star' ? 'cards' : 'party'
      }
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40">{avatarShapes[kind] ?? avatarShapes['sun']}</svg>
    </span>
  );
}
export function ResultSeal({ tone }: { tone: 'win' | 'loss' | 'draw' | 'end' }) {
  return (
    <span className="result-seal" data-tone={tone} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <path
          d="m32 3 8 6 10 1 3 10 6 9-4 10-1 10-10 4-10 6-9-5-11-2-3-10-6-9 5-10 2-10 10-3z"
          fill="var(--seal)"
        />
        <g fill="none" stroke="#24353b" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          {tone === 'win' ? (
            <path d="M21 23h22l-4 12q-7 9-14 0zM32 40v6m-6 0h12m-19-20h-4q0 9 9 10m21-10h4q0 9-9 10" />
          ) : tone === 'draw' ? (
            <path d="M20 26h24M20 37h24" />
          ) : (
            <path d="M18 35q11-12 18-15l-3 12 11-5q-7 15-26 15z" />
          )}
        </g>
      </svg>
    </span>
  );
}
