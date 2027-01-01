import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { lerp } from '../lib/tree';
import type { Metrics, Pos } from '../lib/layout';
import type { BonsaiState } from '../types';

const DURATION = 520;

type Positions = Readonly<Record<string, Pos>>;

export interface Growth {
  /** 節の位置 */
  readonly nodes: Positions;
  /** 枝肌をつなぐ位置 */
  readonly wood: Positions;
  /** 枝の分かれ目。根元のコミット id → 位置 */
  readonly forks: Positions;
  /** 枝の先端（葉と札）の位置 */
  readonly heads: Positions;
}

function still(state: BonsaiState, pos: Positions): Growth {
  const heads: Record<string, Pos> = {};
  for (const b of state.branchOrder) {
    const p = pos[state.branches[b]?.head ?? ''];
    if (p) heads[b] = p;
  }
  return { nodes: pos, wood: pos, forks: {}, heads };
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * 操作のあと、新しいコミットがもとのコミットの場所から動いて付くようにする。
 * 節・枝・葉がばらばらに動くと何が起きたか読めないので、位置を 1 か所で補間し、
 * 描くほうはその時点の位置からすべてを組み立てる。
 */
export function useGrowth(
  state: BonsaiState,
  target: Positions,
  metrics: Metrics,
  origins: Readonly<Record<string, string>>,
): Growth {
  const prev = useRef<{ state: BonsaiState; pos: Positions; metrics: Metrics } | null>(null);
  const frame = useRef(0);
  const [moving, setMoving] = useState<{ state: BonsaiState; growth: Growth } | null>(null);

  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = { state, pos: target, metrics };
    cancelAnimationFrame(frame.current);
    const sameSize =
      before?.metrics.width === metrics.width &&
      before?.metrics.height === metrics.height;
    if (!before || before.state === state || !sameSize || prefersReducedMotion()) {
      setMoving(null);
      return;
    }

    const nodeFrom: Record<string, Pos> = {};
    const woodFrom: Record<string, Pos> = {};
    const forkFrom: Record<string, Pos> = {};
    for (const c of Object.values(state.commits)) {
      const to = target[c.id];
      if (!to) continue;
      const kept = before.pos[c.id];
      if (kept) {
        nodeFrom[c.id] = kept;
        woodFrom[c.id] = kept;
        continue;
      }
      const originId = origins[c.id];
      const origin = originId ? before.pos[originId] : undefined;
      const parent = target[c.parents[0] ?? ''];
      nodeFrom[c.id] = origin ?? to;
      // 載せ替え（もとのコミットが消える）なら枝ごと動かす。
      // それ以外は、取り込む側の先から新しい枝が伸びる
      const replaced = originId !== undefined && !state.commits[originId];
      woodFrom[c.id] = replaced ? (origin ?? to) : origin ? (parent ?? to) : to;
      if (replaced) {
        const oldParent = before.state.commits[originId]?.parents[0];
        const p = oldParent ? before.pos[oldParent] : undefined;
        if (p) forkFrom[c.id] = p;
      }
    }
    const headFrom: Record<string, Pos> = {};
    for (const b of state.branchOrder) {
      const p = before.pos[before.state.branches[b]?.head ?? ''];
      if (p) headFrom[b] = p;
    }

    const at = (t: number): Growth => {
      const mix = (from: Positions): Record<string, Pos> => {
        const out: Record<string, Pos> = {};
        for (const [id, p] of Object.entries(from)) {
          const to = target[id];
          if (to) out[id] = lerp(p, to, t);
        }
        return out;
      };
      const forks: Record<string, Pos> = {};
      for (const [id, p] of Object.entries(forkFrom)) {
        const to = target[state.commits[id]?.parents[0] ?? ''];
        if (to) forks[id] = lerp(p, to, t);
      }
      const heads: Record<string, Pos> = {};
      for (const b of state.branchOrder) {
        const to = target[state.branches[b]?.head ?? ''];
        if (to) heads[b] = lerp(headFrom[b] ?? to, to, t);
      }
      return { nodes: mix(nodeFrom), wood: mix(woodFrom), forks, heads };
    };

    const start = performance.now();
    const tick = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      if (t >= 1) {
        setMoving(null);
        return;
      }
      setMoving({ state, growth: at(1 - (1 - t) ** 3) });
      frame.current = requestAnimationFrame(tick);
    };
    setMoving({ state, growth: at(0) });
    frame.current = requestAnimationFrame(tick);
  }, [state, target, metrics, origins]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return moving && moving.state === state ? moving.growth : still(state, target);
}
