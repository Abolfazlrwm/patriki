import type { ReactNode } from 'react';
import type { StickerId } from '@patriki/protocol';

// Original Nari character: die-cut pomegranate, leaf crown and screen-printed accessories.
const ink = '#4b3148',
  rose = '#ef8391',
  scarlet = '#cf596f',
  gold = '#ffd083',
  mint = '#9fdec6',
  cream = '#fff5dc';
const stroke = (d: string, color = ink, width = 3) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
const shape = (d: string, color: string, outline = true) => (
  <path d={d} fill={color} stroke={outline ? ink : 'none'} strokeWidth="2.1" strokeLinejoin="round" />
);
const star = (x: number, y: number, s = 1) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M0-8l2.6 5.4L9-2l-4.5 4.1L5.7 9 0 5.4-5.7 9l1.2-6.9L-9-2l6.4-.6z"
    fill={gold}
    stroke={ink}
    strokeWidth="1.8"
  />
);
const heart = (x: number, y: number, s = 1) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M0 7C-17-2-9-14 0-6 10-15 17-2 0 7z"
    fill="#faacb8"
    stroke={ink}
    strokeWidth="2"
  />
);
function Prop({ id }: { id: StickerId }): ReactNode {
  switch (id) {
    case 'sunbeam':
      return (
        <>
          {star(24, 26, 0.7)}
          {stroke('M80 17l4-6m1 16l8-2', gold, 3)}
          <circle cx="85" cy="14" r="5" fill={gold} />
        </>
      );
    case 'hello':
      return (
        <>
          {shape('M74 61q9-6 6-16l2-8q2-2 5 2l-1 7 3-5q4-4 5 1l-3 8 4-3q3-2 3 2-4 13-18 18z', mint)}
          {stroke('M89 34l4-6m-12 4l-1-7', gold, 2)}
        </>
      );
    case 'chuckle':
      return (
        <>
          {shape('M10 33q0-14 18-15l7 5-2 13-9 2-7 7 1-9z', cream)}
          {stroke('M16 29l5-3m4 2l4-3', ink, 2)}
          {stroke('M84 52l5-5m-6 13l7-2', scarlet, 3)}
        </>
      );
    case 'giggle':
      return (
        <>
          {heart(15, 48, 0.55)}
          {heart(85, 32, 0.45)}
          {shape('M43 66q9-8 13 0 3 5-3 8l-7-1z', gold)}
        </>
      );
    case 'gasp':
      return (
        <>
          {shape('M73 15l11 2-3 7 9-1-12 16 2-10-6 1z', gold)}
          {stroke('M10 52l9-2m-6 12l8-4', mint, 3)}
        </>
      );
    case 'wow':
      return (
        <>
          {star(19, 24, 0.8)}
          {star(86, 40, 0.6)}
          {star(25, 79, 0.4)}
        </>
      );
    case 'drizzle':
      return (
        <>
          {shape('M4 35q3-19 21-19 17 0 22 16l-9-2-6 3-7-2-8 4-7-1z', '#8fc1de')}
          {stroke('M26 18l3 36q2 9 7 3', ink, 2)}
          {stroke('M77 30l-3 6m12 0l-3 5m-67 8l-3 6', '#6daac8', 2.5)}
        </>
      );
    case 'softheart':
      return (
        <>
          {heart(51, 72, 1.65)}
          {stroke('M29 66l10 5m33-5l-10 6', ink, 4)}
        </>
      );
    case 'steam':
      return (
        <>
          {stroke('M18 40q-10-7-2-14t-2-12m68 29q10-5 3-11t3-9', cream, 4)}
          {shape('M76 60l9 2-6 8 2-6z', gold)}
        </>
      );
    case 'storm':
      return (
        <>
          {shape('M60 22q0-10 10-9 8-8 15 0 10 0 9 10z', '#9f9cc9')}
          {shape('M72 24h8l-4 6h5l-9 9 3-7h-6z', gold)}
        </>
      );
    case 'ponder':
      return (
        <>
          {shape('M66 14q1-9 10-9 9-2 12 6 7 3 2 10-4 4-13 2-11 1-11-9z', cream)}
          {stroke('M74 13q3-4 6-1l-3 4m0 3v.3', ink, 1.8)}
          <circle cx="65" cy="26" r="3" fill={cream} />
        </>
      );
    case 'study':
      return (
        <>
          {shape('M27 70l17-3 11 3 15-7 8 15-18 9-13-4-12 2z', mint)}
          {stroke('M54 71l6 15m-24-12l10-1m13-2l8-3', ink, 1.6)}
          {stroke('M33 52h31', ink, 2)}
          <g fill="none" stroke={ink} strokeWidth="2.6">
            <circle cx="40" cy="53" r="6" />
            <circle cx="57" cy="52" r="6" />
          </g>
        </>
      );
    case 'good-game':
      return (
        <>
          {shape('M12 72l15-4 3 5 42-5 9-5 8 12-12 6-51 5-11 2 2-7z', mint)}
          {stroke('M39 77l5 4 11-11', ink, 3)}
          {star(68, 76, 0.38)}
        </>
      );
    case 'salute':
      return (
        <>
          {shape('M25 39q3-12 22-15 18-1 23 9l-16 6-24 5z', '#6d96b6')}
          {shape('M51 35l23-5 5 3-21 7z', cream)}
          {stroke('M73 60l-7-13 6-6', gold, 5)}
        </>
      );
    case 'well-played':
      return (
        <>
          {shape(
            'M64 69l-4-10q1-6 5-2l4 6-1-13q2-4 4 0l3 12 2-9q3-3 4 1l-2 13 6-6q3-2 3 3-3 13-14 16z',
            gold,
          )}
          {stroke('M79 44l5-6m1 13l7-3', mint, 3)}
        </>
      );
    case 'bow':
      return (
        <>
          {shape('M33 71l12-5 9 3 11-6 1 14-13-4-9 1-12 6z', '#64b5a6')}
          {stroke('M79 44q8 6 7 15m-5-2l5 4 3-5', ink, 2.5)}
        </>
      );
    case 'bravo':
      return (
        <>
          {stroke('M74 82l8-59', ink, 3)}
          {shape('M81 22l16 3-5 8 4 6-18-2z', mint)}
          {star(87, 30, 0.37)}
          {star(19, 37, 0.55)}
        </>
      );
    case 'confetti':
      return (
        <>
          {shape('M39 31l8-27 13 23z', gold)}
          {stroke('M44 20l10-4', scarlet, 3)}
          {[
            [14, 40],
            [82, 18],
            [87, 63],
            [23, 17],
            [17, 71],
          ].map(([x, y], i) => (
            <rect
              key={i}
              x={x}
              y={y}
              width="4"
              height="8"
              rx="1"
              fill={i % 2 ? mint : gold}
              transform={`rotate(${i * 20} ${x} ${y})`}
            />
          ))}
        </>
      );
    case 'champion':
      return (
        <>
          {shape('M60 57h25l-4 12q-4 8-11 6-8-3-10-18z', gold)}
          {stroke('M59 59h-5q-1 9 9 10m23-10h5q0 8-9 10m-9 6v7m-8 1h15', ink, 2.6)}
          {star(72, 64, 0.45)}
        </>
      );
    case 'laurel':
      return (
        <>
          {stroke('M37 86Q10 72 16 45m46 40q26-16 20-41', '#36785d', 2.8)}
          {[
            [16, 51],
            [16, 60],
            [22, 69],
            [28, 77],
            [82, 50],
            [82, 60],
            [78, 69],
            [71, 77],
          ].map(([x = 0, y = 0], i) => (
            <ellipse
              key={i}
              cx={x}
              cy={y}
              rx="4.5"
              ry="2.8"
              transform={`rotate(${i < 4 ? -45 : 45} ${x} ${y})`}
              fill={mint}
              stroke="#37775c"
            />
          ))}
        </>
      );
    case 'again':
      return (
        <>
          {stroke('M17 57q-7-27 11-36m-7 0l9-2-2 9', mint, 4)}
          {stroke('M80 55q9 16-1 25m7-1l-8 3-1-9', gold, 4)}
        </>
      );
    case 'rewind':
      return (
        <>
          {shape('M62 66l13-9v16zM74 65l14-10v19z', gold)}
          {stroke('M15 32h14m-17 6h10', mint, 3)}
        </>
      );
    case 'nice-move':
      return (
        <>
          {shape('M65 80l3-12 9-5-7 2-4-4 6-7 4-1 2-5 6 7 3 10-3 15z', cream)}
          {stroke('M65 83h22', gold, 4)}
          {star(85, 44, 0.5)}
        </>
      );
    case 'bullseye':
      return (
        <>
          {[12, 8, 4].map((r, i) => (
            <circle
              key={r}
              cx="77"
              cy="58"
              r={r}
              fill={i % 2 ? cream : scarlet}
              stroke={ink}
              strokeWidth="1"
            />
          ))}
          {stroke('M77 58l15-17m-5 5l1-8m-1 8l9-2', ink, 2.5)}
        </>
      );
    case 'oops':
      return (
        <>
          {shape('M63 54l8-4 7 12-7 4z', gold)}
          {stroke('M67 55l3 4m0-5l3 4', ink, 1)}
          {shape('M20 33q-8 10-3 13 9 2 3-13z', '#a9d9e4')}
        </>
      );
    case 'tumble':
      return (
        <>
          {stroke('M12 51q0-12 10-18m-6 0l7-1-1 7', mint, 3)}
          {star(77, 24, 0.6)}
          {stroke('M74 76l10-2m-8 7l12-1', ink, 2)}
        </>
      );
    case 'lets-play':
      return (
        <g transform="rotate(-13 74 68)">
          {shape('M63 55h22q3 0 3 4v17q0 4-4 4H62z', gold)}
          {[
            [67, 60],
            [82, 60],
            [75, 67],
            [67, 74],
            [82, 74],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2" fill={ink} />
          ))}
        </g>
      );
    case 'deal':
      return (
        <>
          {shape('M58 62l16-6 8 23-16 6z', mint)}
          {shape('M69 59l16 1-1 23-16-1z', cream)}
          {heart(77, 70, 0.45)}
        </>
      );
  }
}
const smiles = new Set<StickerId>([
  'sunbeam',
  'hello',
  'chuckle',
  'giggle',
  'bow',
  'good-game',
  'salute',
  'well-played',
  'bravo',
  'confetti',
  'champion',
  'laurel',
  'again',
  'nice-move',
  'lets-play',
  'deal',
  'bullseye',
]);
function Face({ id }: { id: StickerId }) {
  const surprised = id === 'gasp' || id === 'wow';
  const down = id === 'drizzle' || id === 'softheart' || id === 'oops';
  const angry = id === 'storm' || id === 'steam';
  return (
    <>
      {id === 'wow' ? (
        <>
          {star(41, 52, 0.6)}
          {star(58, 52, 0.6)}
        </>
      ) : id === 'chuckle' || id === 'giggle' ? (
        stroke('M35 54l6-4 5 4m8-1l5-4 5 4')
      ) : (
        <>
          <ellipse cx="41" cy="53" rx={surprised ? 3.5 : 2.7} ry={surprised ? 5 : 3.7} fill={ink} />
          <ellipse cx="58" cy="52" rx={surprised ? 3.5 : 2.7} ry={surprised ? 5 : 3.7} fill={ink} />
        </>
      )}
      {angry
        ? stroke('M34 47l11 3m9-1l10-5', ink, 2.8)
        : down
          ? stroke('M35 49l8-4m11 0l9 3', ink, 2)
          : id === 'ponder'
            ? stroke('M34 46l8-1m12-2l8 3', ink, 2)
            : null}
      {surprised ? (
        <ellipse cx="50" cy="62" rx="4.5" ry="5.5" fill={ink} />
      ) : id === 'chuckle' ? (
        shape('M40 61q9 4 19-2-6 19-19 2z', ink)
      ) : smiles.has(id) ? (
        stroke('M43 62q8 8 16-2')
      ) : down || angry ? (
        stroke('M44 66q6-6 12-2')
      ) : (
        stroke('M46 63l8-2')
      )}
    </>
  );
}
export function StickerArt({ id, label, size = 84 }: { id: StickerId; label: string; size?: number }) {
  const tilt: Partial<Record<StickerId, number>> = {
    tumble: 46,
    bow: 17,
    hello: -9,
    giggle: -12,
    drizzle: 7,
    again: -14,
    rewind: 10,
    steam: -6,
    salute: -5,
  };
  return (
    <svg
      viewBox="0 0 100 96"
      width={size}
      height={size * 0.96}
      role="img"
      aria-label={label}
      data-sticker={id}
      className="nari-sticker"
    >
      <ellipse cx="50" cy="86" rx="27" ry="4" fill={ink} opacity=".12" />
      <g transform={`rotate(${tilt[id] ?? 0} 49 53)`}>
        {stroke('M37 77l-6 6-5-1m33-5l4 6 6-1', ink, 5)}
        {shape(
          'M28 37q2-10 15-14l-2-10 9 5 5-12 4 13 10-5-5 14q14 6 15 24 3 24-18 29-26 7-38-12-11-21 5-32z',
          cream,
          false,
        )}
        {shape('M38 31l-4-14 12 6 6-13 5 13 12-6-6 16z', gold)}
        {shape('M24 51q-1-21 22-24 23-3 31 17 10 26-15 34-31 10-38-18z', rose)}
        {shape('M27 63q15 17 38 9l9-6q-11 18-34 13z', scarlet, false)}
        {stroke('M32 45q2-7 10-10', '#ffdbcd', 4)}
        <g fill="#cc596c">
          <ellipse cx="35" cy="60" rx="4" ry="2" />
          <ellipse cx="65" cy="60" rx="4" ry="2" />
        </g>
        {stroke(
          smiles.has(id) ? 'M26 60q-11 1-13-9m62 7q11-4 10-12' : 'M27 60q-8 7-9 4m56-6q7 7 9 4',
          ink,
          3.2,
        )}
        <Face id={id} />
      </g>
      <Prop id={id} />
    </svg>
  );
}
