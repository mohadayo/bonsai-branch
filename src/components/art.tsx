import type { ReactElement } from 'react';
import type { Tones } from '../palette';
import { TAG_H, tagWidth } from '../lib/tree';
import type { WoodShape } from '../lib/wood';

/** 木の部品。どれも動きを持たない。動かすかどうかは使う側が決める */

export function Wood({
  shape,
  tones,
}: {
  shape: WoodShape;
  tones: Tones;
}): ReactElement {
  return (
    <>
      <path d={shape.body} fill={tones.wood} strokeLinejoin="round" />
      <path d={shape.light} fill={tones.woodLight} opacity={0.6} />
      <path d={shape.dark} fill="#2a1a10" opacity={0.22} />
    </>
  );
}

interface PadLayers {
  readonly dark: string;
  readonly mid: string;
  readonly light: string;
}

function disc(x: number, y: number, r: number): string {
  const f = (n: number): string => n.toFixed(1);
  return `M ${f(x - r)} ${f(y)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0 Z`;
}

/** 位置だけで決まる 0〜1 の値。描くたびに葉の形が変わらないよう、乱数は使わない */
function grain(n: number): number {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * 葉の棚 1 枚。小さな葉のかたまりを、下は平ら・上はこんもりに並べる。
 * 濃い・中・明るいの 3 段に分け、明るいものほど上に置いて丸みを出す。
 */
function padLayers(cx: number, bottom: number, w: number, h: number): PadLayers {
  let dark = '';
  let mid = '';
  let light = '';
  const step = 5.2;
  const cols = Math.round(w / step);
  for (let i = 0; i <= cols; i++) {
    const u = (i / cols) * 2 - 1;
    const x = cx + (u * w) / 2;
    const dome = Math.sqrt(Math.max(0, 1 - u * u)) * h;
    const k = grain(i + cx * 3.7 + w);
    const r = 3.9 + k * 1.7;
    dark += disc(x, bottom - r * 0.72, r);
    const levels = Math.max(1, Math.round(dome / 5));
    for (let j = 0; j < levels; j++) {
      const v = (j + 0.5) / levels;
      const k2 = grain(i * 7.3 + j * 13.9 + w);
      const y = bottom - 4.2 - v * dome;
      mid += disc(x + (k2 - 0.5) * 4, y, 3.3 + k2 * 1.9);
      if (v > 0.42 && k2 > 0.34) {
        light += disc(x + (k2 - 0.5) * 5 - 1, y - 1.6, 1.7 + k2 * 1.5);
      }
    }
  }
  return { dark, mid, light };
}

/**
 * [中心 x, 下端 y, 幅, 高さ]。節の中心が原点。
 * 左右を不ぞろいにして、片側の棚だけ低く張り出す。文はその反対側に置くので重ならない
 */
const PADS: ReadonlyArray<PadLayers> = [
  padLayers(29, -12, 44, 9),
  padLayers(-15, -24, 50, 12),
  padLayers(6, -33, 62, 18),
];

/** 花の付く場所。葉の棚の上に散らす */
export const BLOSSOM_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [8, -47, 1],
  [-22, -32, 0.9],
  [34, -19, 0.9],
  [-8, -38, 0.78],
  [26, -41, 0.82],
  [-34, -27, 0.7],
  [46, -15, 0.7],
];

export function Foliage({
  tones,
  scale,
  flip = false,
}: {
  tones: Tones;
  scale: number;
  /** 低い棚を左に出す */
  flip?: boolean;
}): ReactElement {
  return (
    <g
      transform={`scale(${flip ? -scale : scale}, ${scale})`}
      pointerEvents="none"
    >
      {/* 棚を支える小枝。無いと葉が宙に浮いて見える */}
      <path
        d="M 0 0 Q 2 -18 8 -34 M 1 -7 Q 12 -12 28 -13 M 1 -12 Q -4 -20 -14 -25"
        stroke={tones.wood}
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
      {PADS.map((pad, i) => (
        <g key={i}>
          <path d={pad.dark} fill={tones.leafDark} />
          <path d={pad.mid} fill={tones.leaf} />
          <path d={pad.light} fill={tones.leafLight} />
        </g>
      ))}
    </g>
  );
}

/** 梅に似せた五弁の花 */
export function Blossom({
  x,
  y,
  size = 1,
}: {
  x: number;
  y: number;
  size?: number;
}): ReactElement {
  const r = 3.7 * size;
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none">
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle
            key={i}
            cx={Math.cos(a) * r * 1.02}
            cy={Math.sin(a) * r * 1.02}
            r={r}
            fill="#fbe3e8"
            stroke="#d98a9c"
            strokeWidth={0.7}
          />
        );
      })}
      <circle r={r * 0.9} fill="#fbe3e8" />
      <circle r={1.5 * size} fill="#c9963f" />
    </g>
  );
}

export interface Glaze {
  readonly body: string;
  readonly shade: string;
  readonly rim: string;
}

/** 鉢の釉薬。盤面では朱泥だけを使い、棚では問題ごとに変える */
export const GLAZES: Readonly<Record<string, Glaze>> = {
  shudei: { body: '#84553d', shade: '#6a4230', rim: '#9a6a50' },
  ruri: { body: '#34536b', shade: '#274053', rim: '#4d6f88' },
  seiji: { body: '#7f9f97', shade: '#64837b', rim: '#9db9b1' },
  ame: { body: '#8d6a34', shade: '#6f5226', rim: '#aa8650' },
  shinsha: { body: '#8c3f4d', shade: '#6f303c', rim: '#a85f6b' },
  hakuji: { body: '#dfe3dd', shade: '#bcc4bd', rim: '#f2f4f0' },
  /** まだ植えていない鉢。釉薬を掛ける前の色 */
  suyaki: { body: '#b3a795', shade: '#978b79', rim: '#c5baa9' },
};

export function Pot({
  x,
  y,
  scale = 1,
  glaze = GLAZES['shudei']!,
  empty = false,
}: {
  x: number;
  /** 土の面 */
  y: number;
  scale?: number;
  glaze?: Glaze;
  empty?: boolean;
}): ReactElement {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* 脚 */}
      <path d="M -40 30 h 15 l -2 6 h -11 Z M 25 30 h 15 l -2 6 h -11 Z" fill={glaze.shade} />
      <path
        d="M -55 4 L 55 4 L 48 28 Q 47 32 42 32 L -42 32 Q -47 32 -48 28 Z"
        fill={glaze.body}
      />
      <path
        d="M -51.5 16 L 51.5 16 L 48 28 Q 47 32 42 32 L -42 32 Q -47 32 -48 28 Z"
        fill={glaze.shade}
        opacity={0.5}
      />
      {/* 土と苔。縁より奥に見えるよう、縁を最後に重ねる */}
      <path d="M -52 2 Q 0 -7 52 2 Z" fill="#4a3626" />
      {!empty && (
        <>
          <path d="M -50 2 Q -44 -6 -30 -5 Q -20 -4 -14 2 Z" fill="#6c8455" />
          <path d="M 12 2 Q 20 -7 33 -5 Q 45 -4 50 2 Z" fill="#7b9462" />
          <path d="M -40 1 Q -34 -4 -27 -3 Q -22 -2 -19 1 Z" fill="#93ab74" opacity={0.7} />
        </>
      )}
      <rect x={-58} y={0} width={116} height={6.5} rx={2.5} fill={glaze.rim} />
      <rect x={-58} y={4} width={116} height={2.5} rx={1.2} fill={glaze.shade} opacity={0.45} />
    </g>
  );
}

export function Knot({
  tones,
  isMerge,
  isHead,
  scale = 1,
}: {
  tones: Tones;
  isMerge: boolean;
  isHead: boolean;
  scale?: number;
}): ReactElement {
  const r = (isHead ? 8 : 7) * (0.5 + scale / 2);
  return (
    <>
      <circle r={r + 2.4} fill="#fbf7ee" />
      <circle r={r} fill={tones.mark} />
      {isMerge && <circle r={r * 0.42} fill="#fbf7ee" />}
    </>
  );
}

/** 樹名札。枝の名前はここにだけ書く */
export function NameTag({
  name,
  tones,
}: {
  name: string;
  tones: Tones;
}): ReactElement {
  const w = tagWidth(name);
  return (
    <>
      <rect x={-w / 2} y={-TAG_H / 2} width={w} height={TAG_H} rx={3} fill={tones.mark} />
      <text
        y={4.3}
        textAnchor="middle"
        fontSize={12}
        fontWeight={500}
        fontFamily="'JetBrains Mono', ui-monospace, monospace"
        fill="#fff"
      >
        {name}
      </text>
    </>
  );
}
