import type { Pos } from './layout';

/** 枝の輪郭。中心線を引いてから、根元側を太く先を細くした帯にする */

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * 通る点をなめらかにつなぐ。向きは両隣から取り、強さは区間の長さに比例させる。
 * 根元のように短い区間と長い区間が隣り合っても、曲線がねじれない
 */
function throughPoints(points: ReadonlyArray<Pos>, steps = 10): Point[] {
  if (points.length < 2) return [...points];
  const last = points.length - 1;
  const span = (i: number): number =>
    Math.hypot(points[i + 1]!.x - points[i]!.x, points[i + 1]!.y - points[i]!.y) || 1;
  const slope = (i: number): Point => {
    const a = Math.max(0, i - 1);
    const b = Math.min(last, i + 1);
    let length = 0;
    for (let k = a; k < b; k++) length += span(k);
    return {
      x: (points[b]!.x - points[a]!.x) / length,
      y: (points[b]!.y - points[a]!.y) / length,
    };
  };
  const out: Point[] = [];
  for (let i = 0; i < last; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    const third = span(i) / 3;
    const m = slope(i);
    const n = slope(i + 1);
    const curve = cubic(
      p,
      { x: p.x + m.x * third, y: p.y + m.y * third },
      { x: q.x - n.x * third, y: q.y - n.y * third },
      q,
      steps,
    );
    out.push(...(i === 0 ? curve : curve.slice(1)));
  }
  return out;
}

function cubic(p0: Pos, p1: Pos, p2: Pos, p3: Pos, steps: number): Point[] {
  const out: Point[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const u = 1 - t;
    const mix = (a: number, b: number, c: number, d: number): number =>
      u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    out.push({ x: mix(p0.x, p1.x, p2.x, p3.x), y: mix(p0.y, p1.y, p2.y, p3.y) });
  }
  return out;
}

/** 分かれ目から横へ張り出し、先で立ち上がる */
export function forkCurve(from: Pos, to: Pos, steps = 16): Point[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const c1 = { x: from.x + dx * 0.5, y: from.y + dy * 0.08 };
  const c2 = { x: to.x - dx * 0.04, y: to.y - dy * 0.62 };
  return cubic(from, c1, c2, to, steps);
}

function band(
  line: ReadonlyArray<Point>,
  widthAt: (t: number) => number,
  offset = 0,
): string {
  const left: Point[] = [];
  const right: Point[] = [];
  const last = line.length - 1;
  for (let i = 0; i <= last; i++) {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(last, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const t = i / last;
    const w = widthAt(t);
    const p = line[i]!;
    const o = offset * w;
    left.push({ x: p.x + nx * (w / 2 + o), y: p.y + ny * (w / 2 + o) });
    right.push({ x: p.x - nx * (w / 2 - o), y: p.y - ny * (w / 2 - o) });
  }
  const f = (p: Point): string => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  return `M ${left.map(f).join(' L ')} L ${right.reverse().map(f).join(' L ')} Z`;
}

export interface WoodShape {
  readonly body: string;
  readonly light: string;
  readonly dark: string;
}

function shape(line: Point[], widthAt: (t: number) => number): WoodShape {
  return {
    body: band(line, widthAt),
    // 光の当たる側だけ、細く明るい筋を入れる
    light: band(line, (t) => widthAt(t) * 0.26, 0.95),
    // 反対側には影を付ける。丸みが出て、平たい帯に見えない
    dark: band(line, (t) => widthAt(t) * 0.3, -1.14),
  };
}

/** 幹。土の中から立ち上がり、根元だけ裾が広がる */
export function trunkShape(
  soil: Pos,
  nodes: ReadonlyArray<Pos>,
  scale: number,
): WoodShape {
  const line = throughPoints([soil, ...nodes]);
  const base = 27 * scale;
  const tip = nodes.length > 1 ? 9 * scale : 20 * scale;
  const flareEnd = nodes.length > 1 ? 0.95 / nodes.length : 0.95;
  return shape(line, (t) => {
    const flare = t < flareEnd ? (1 - t / flareEnd) ** 1.6 * 24 * scale : 0;
    return base + (tip - base) * t ** 0.8 + flare;
  });
}

/** 脇の枝。分かれ目から先端まで 1 本の帯にする */
export function branchShape(
  from: Pos,
  nodes: ReadonlyArray<Pos>,
  scale: number,
): WoodShape {
  const first = nodes[0];
  if (!first) return { body: '', light: '', dark: '' };
  const line = [...forkCurve(from, first), ...throughPoints(nodes).slice(1)];
  const base = 16 * scale;
  const tip = 7 * scale;
  return shape(line, (t) => base + (tip - base) * t ** 0.65);
}

/** 合流の線。取り込んだ枝の先から、合流したコミットへ渡す */
function joinControls(from: Pos, to: Pos): [Pos, Pos] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return [
    { x: from.x + dx * 0.06, y: from.y + dy * 0.7 },
    { x: to.x - dx * 0.5, y: to.y - dy * 0.05 },
  ];
}

export function joinLine(from: Pos, to: Pos): string {
  const [a, b] = joinControls(from, to);
  return `M ${from.x} ${from.y} C ${a.x} ${a.y}, ${b.x} ${b.y}, ${to.x} ${to.y}`;
}

export function joinCurve(from: Pos, to: Pos, steps = 12): Pos[] {
  const [a, b] = joinControls(from, to);
  return cubic(from, a, b, to, steps);
}
