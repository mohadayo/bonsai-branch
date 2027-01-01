import { computeGenerations } from './dag';
import {
  placeCommits,
  placeLabels,
  type Label,
  type Metrics,
  type Obstacle,
  type Pos,
  type Rect,
} from './layout';
import { forkCurve, joinCurve } from './wood';
import type { BonsaiState, Commit } from '../types';

/** 一続きに描く枝。コミットの並びを、幹または脇枝として 1 本にまとめたもの */
export interface Limb {
  readonly key: string;
  readonly branch: string;
  /** 分かれ目のコミット。null なら根を持つ幹 */
  readonly from: string | null;
  readonly commits: ReadonlyArray<string>;
}

export interface Join {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly fromBranch: string;
}

export function limbsOf(state: BonsaiState): Limb[] {
  const gen = computeGenerations(state);
  const limbs: Array<Limb & { commits: string[] }> = [];
  for (const branch of state.branchOrder) {
    const own = Object.values(state.commits)
      .filter((c) => c.branch === branch)
      .sort((a, b) => (gen[a.id] ?? 0) - (gen[b.id] ?? 0));
    let previous: string | null = null;
    for (const c of own) {
      const parent = c.parents[0] ?? null;
      if (parent !== null && parent === previous) {
        limbs[limbs.length - 1]!.commits.push(c.id);
      } else {
        limbs.push({ key: c.id, branch, from: parent, commits: [c.id] });
      }
      previous = c.id;
    }
  }
  return limbs;
}

export function joinsOf(state: BonsaiState): Join[] {
  const joins: Join[] = [];
  for (const c of Object.values(state.commits)) {
    for (const p of c.parents.slice(1)) {
      const parent = state.commits[p];
      if (parent) {
        joins.push({
          key: `${p}-${c.id}`,
          from: p,
          to: c.id,
          fromBranch: parent.branch,
        });
      }
    }
  }
  return joins;
}

export function rootOf(state: BonsaiState): Commit | undefined {
  return Object.values(state.commits).find((c) => c.parents.length === 0);
}

export interface Tip {
  readonly branch: string;
  readonly commit: string;
  /** 同じコミットを指す枝のうち何番目か。札を積む段 */
  readonly stack: number;
  /** その節を押したときに選ばれる枝か */
  readonly owner: boolean;
}

/** 枝ごとの先端。同じコミットに重なったら、そのコミットを作った枝を先頭にする */
export function tipsOf(state: BonsaiState): Tip[] {
  const byCommit = new Map<string, string[]>();
  for (const b of state.branchOrder) {
    const head = state.branches[b]?.head;
    if (!head) continue;
    const list = byCommit.get(head) ?? [];
    if (state.commits[head]?.branch === b) list.unshift(b);
    else list.push(b);
    byCommit.set(head, list);
  }
  const tips: Tip[] = [];
  for (const [commit, branches] of byCommit) {
    branches.forEach((branch, i) => {
      tips.push({ branch, commit, stack: i, owner: i === 0 });
    });
  }
  return tips;
}

export function lerp(a: Pos, b: Pos, t: number): Pos {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// ---- 葉・札の大きさと、文の置き場所 ----

/** 葉のいちばん上（節の中心から、木の大きさ 1 のとき） */
export const FOLIAGE_TOP = 58;
export const TAG_H = 21;

export function tagWidth(name: string): number {
  return Math.round(name.length * 7.3 + 16);
}

/** 札の位置。同じ節に枝が重なったら、上へ積む */
export function tagY(m: Metrics, stack: number): number {
  return -FOLIAGE_TOP * m.scale - 15 - stack * (TAG_H + 4);
}

/** 枠の隅に書く「いま」「見本」の範囲。styles.css の .stand-label と揃える */
export function headingRect(m: Metrics, side: 'left' | 'right'): Rect {
  const [w, h] = m.textSize < 14 ? [44, 32] : [52, 38];
  return { x: side === 'left' ? 0 : m.width - w, y: 0, w, h };
}

/** 「いま」「見本」を書く側。ふだんは左、完成形の札が左上まで来る問題だけ右 */
export function headingSide(goal: BonsaiState, m: Metrics): 'left' | 'right' {
  const h = headingRect(m, 'left');
  const placed = placeCommits(goal, m);
  const covered = tipsOf(goal).some((tip) => {
    const p = placed[tip.commit]!;
    const w = tagWidth(tip.branch);
    const y = p.y + tagY(m, tip.stack) - TAG_H / 2;
    return [
      { x: p.x - w / 2, y, w, h: TAG_H },
      ...crownRects(p, m.scale, false),
    ].some((r) => r.x < h.w && r.y < h.h);
  });
  return covered ? 'right' : 'left';
}

/** 葉の棚のおおよその範囲。低い棚は、文のない側に張り出す */
export function crownRects(
  p: Pos,
  scale: number,
  flip: boolean,
): Array<{ x: number; y: number; w: number; h: number }> {
  const at = (x0: number, x1: number, y0: number, y1: number) => {
    const [a, b] = flip ? [-x1, -x0] : [x0, x1];
    return {
      x: p.x + a * scale,
      y: p.y + y0 * scale,
      w: (b - a) * scale,
      h: (y1 - y0) * scale,
    };
  };
  return [at(3, 55, -28, -12), at(-44, 38, -57, -24)];
}

export interface Labels {
  readonly labels: Readonly<Record<string, Label>>;
  /** 低い棚を左に出す枝 */
  readonly flips: ReadonlySet<string>;
}

export function labelsFor(
  state: BonsaiState,
  m: Metrics,
  positions: Readonly<Record<string, Pos>>,
): Labels {
  const tips = tipsOf(state);
  const last = state.branchOrder.length - 1;
  let flips = new Set(
    state.branchOrder.filter((_, i) => i > 0 || last === 0),
  );
  let labels: Record<string, Label> = {};
  // 葉の向きは文の側で決まり、文の場所は葉の向きで決まる。2 回まわせば落ち着く
  for (let pass = 0; pass < 2; pass++) {
    const obstacles: Obstacle[] = [];
    for (const t of tips) {
      const p = positions[t.commit];
      if (!p) continue;
      const w = tagWidth(state.branches[t.branch]?.name ?? t.branch);
      obstacles.push({
        x: p.x - w / 2 - 2,
        y: p.y + tagY(m, t.stack) - TAG_H / 2 - 2,
        w: w + 4,
        h: TAG_H + 4,
        weight: 8,
      });
      if (t.owner) {
        for (const r of crownRects(p, m.scale, flips.has(t.branch))) {
          obstacles.push({ ...r, weight: 5, skip: t.commit });
        }
        // 自分の葉は文の反対側へ張り出すので、置く側ごとに形が変わる
        for (const side of ['left', 'right'] as const) {
          for (const r of crownRects(p, m.scale, side === 'right')) {
            obstacles.push({ ...r, weight: 5, own: t.commit, side });
          }
        }
      }
    }
    for (const c of Object.values(state.commits)) {
      const p = positions[c.id];
      if (p) obstacles.push({ x: p.x - 12, y: p.y - 12, w: 24, h: 24, weight: 8 });
    }
    const along = (points: ReadonlyArray<Pos>, half: number, weight: number): void => {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]!;
        const b = points[i]!;
        obstacles.push({
          x: Math.min(a.x, b.x) - half,
          y: Math.min(a.y, b.y) - half / 2,
          w: Math.abs(a.x - b.x) + half * 2,
          h: Math.abs(a.y - b.y) + half,
          weight,
        });
      }
    };
    for (const limb of limbsOf(state)) {
      const nodes = limb.commits.flatMap((id) => positions[id] ?? []);
      along(nodes, 7 * m.scale, 3);
      const from = limb.from ? positions[limb.from] : undefined;
      if (from && nodes[0]) along(forkCurve(from, nodes[0], 8), 6 * m.scale, 3);
    }
    for (const j of joinsOf(state)) {
      const a = positions[j.from];
      const b = positions[j.to];
      if (a && b) along(joinCurve(a, b, 8), 3, 3);
    }
    labels = placeLabels(state, m, positions, obstacles);
    const next = new Set<string>();
    state.branchOrder.forEach((b, i) => {
      const tip = tips.find((t) => t.branch === b);
      const label = tip ? labels[tip.commit] : undefined;
      if (label ? label.side === 'right' : i > 0) next.add(b);
    });
    flips = next;
  }
  return { labels, flips };
}
