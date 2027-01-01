import { describe, expect, it } from 'vitest';
import {
  cherryPickBranch,
  computeGenerations,
  mergeBranches,
  rebaseBranch,
  revertBranch,
  squashMergeBranches,
} from '../src/lib/dag';
import {
  centeredIn,
  fitMetrics,
  frameOf,
  placeCommits,
  wrapMessage,
  POT_DEPTH,
  POT_HALF_W,
  type Rect,
} from '../src/lib/layout';
import {
  crownRects,
  headingRect,
  headingSide,
  labelsFor,
  tagWidth,
  tagY,
  tipsOf,
  TAG_H,
} from '../src/lib/tree';
import { stages } from '../src/stages';

const DESKTOP = { width: 660, height: 440 };
const MOBILE = { width: 358, height: 320 };

describe('layout — 操作しても木は動かない', () => {
  for (const stage of stages) {
    it(`${stage.id} - 始めから目標まで、同じコミットは同じ場所にある`, () => {
      for (const size of [DESKTOP, MOBILE]) {
        const m = fitMetrics(frameOf(stage.initial, stage.goal), size);
        const before = placeCommits(stage.initial, m);
        const after = placeCommits(stage.goal, m);
        const gi = computeGenerations(stage.initial);
        const gg = computeGenerations(stage.goal);
        for (const id of Object.keys(stage.initial.commits)) {
          if (!stage.goal.commits[id]) continue;
          // 世代が同じまま残るコミットは、1px も動かない
          if (gi[id] === gg[id]) expect(after[id]).toEqual(before[id]);
        }
      }
    });

    it(`${stage.id} - 始めも目標も枠の中に収まる`, () => {
      for (const size of [DESKTOP, MOBILE]) {
        const m = fitMetrics(frameOf(stage.initial, stage.goal), size);
        for (const st of [stage.initial, stage.goal]) {
          for (const p of Object.values(placeCommits(st, m))) {
            expect(p.x).toBeGreaterThan(0);
            expect(p.x).toBeLessThan(size.width);
            expect(p.y).toBeGreaterThan(40);
            expect(p.y).toBeLessThan(size.height);
          }
        }
      }
    });
  }

  it('枠の段数を超える操作をしても、根元の高さは変わらない', () => {
    const stage = stages[0]!;
    const frame = frameOf(stage.initial, stage.goal);
    const small = fitMetrics(frame, DESKTOP);
    const tall = fitMetrics(frame, DESKTOP, undefined, 9);
    expect(tall.rowH).toBeLessThan(small.rowH);
    expect(tall.scale).toBe(small.scale);
    const root = Object.values(stage.initial.commits).find(
      (c) => c.parents.length === 0,
    )!;
    expect(placeCommits(stage.initial, tall)[root.id]!.y).toBe(
      placeCommits(stage.initial, small)[root.id]!.y,
    );
  });
});

describe('layout — いまと見本は同じ大きさ', () => {
  it('2 つの枠のうち狭いほうに合わせた 1 組の間隔を、両方で使える', () => {
    for (const stage of stages) {
      const frame = frameOf(stage.initial, stage.goal);
      const sample = { width: 400, height: 440 };
      const m = fitMetrics(frame, DESKTOP, sample);
      const s = centeredIn(m, frame, sample);
      expect([s.colW, s.rowH, s.scale]).toEqual([m.colW, m.rowH, m.scale]);
      // 鉢も、いちばん上の札も、見本の枠の中に入る
      expect(s.baseX - POT_HALF_W * s.scale).toBeGreaterThan(0);
      expect(s.rootY - frame.rows * s.rowH + tagY(s, 0) - TAG_H / 2).toBeGreaterThan(0);
      expect(s.baseX + (frame.cols - 1) * s.colW + 46).toBeLessThan(sample.width);
      expect(s.soilY + POT_DEPTH * s.scale).toBeLessThan(sample.height);
    }
  });
});

describe('どんな大きさの画面でも、木が枠からはみ出さない', () => {
  // 盤面の幅と高さ。見本が横に並ぶ PC と、同じ場所で入れ替わるスマホ・タブレット
  const sizes: Array<[number, number, number]> = [];
  for (let h = 180; h <= 900; h += 20) {
    for (const w of [292, 332, 347, 362, 384, 400, 500, 620, 732]) sizes.push([w, h, w]);
    for (const w of [460, 560, 640, 756, 810]) sizes.push([w, h, Math.round(w / 1.62)]);
  }
  for (const [i, stage] of stages.entries()) {
    it(`${i + 1} 問目`, () => {
      const frame = frameOf(stage.initial, stage.goal);
      const out: string[] = [];
      for (const [w, h, sw] of sizes) {
        const board = { width: w, height: h };
        const sample = { width: sw, height: h };
        const m = fitMetrics(frame, board, sample);
        for (const [where, at, state] of [
          ['いま', m, stage.initial],
          ['いま', m, stage.goal],
          ['見本', centeredIn(m, frame, sample), stage.goal],
        ] as const) {
          const pos = placeCommits(state, at);
          for (const tip of tipsOf(state)) {
            const top = pos[tip.commit]!.y + tagY(at, tip.stack) - TAG_H / 2;
            if (top < 0) out.push(`${where} ${w}x${h} 札 ${tip.branch} ${Math.round(top)}`);
          }
          if (at.baseX - POT_HALF_W * at.scale < 0) out.push(`${where} ${w}x${h} 鉢`);
        }
      }
      expect(out.slice(0, 6)).toEqual([]);
    });
  }
});

describe('「いま」「見本」の見出しに札と葉がかからない', () => {
  const boards = [
    ['PC', { width: 756, height: 420 }, { width: 466, height: 420 }],
    ['低い PC', { width: 600, height: 320 }, { width: 370, height: 320 }],
    ['大きい画面', { width: 810, height: 620 }, { width: 500, height: 620 }],
    ['スマホ', { width: 362, height: 412 }, { width: 362, height: 412 }],
    ['小さいスマホ', { width: 332, height: 260 }, { width: 332, height: 260 }],
  ] as const;
  for (const [name, board, sample] of boards) {
    it(name, () => {
      const hits: string[] = [];
      for (const stage of stages) {
        const frame = frameOf(stage.initial, stage.goal);
        const m = fitMetrics(frame, board, sample);
        const s = centeredIn(m, frame, sample);
        for (const [where, at, state] of [
          ['いま（始め）', m, stage.initial],
          ['いま（完成）', m, stage.goal],
          ['見本', s, stage.goal],
        ] as const) {
          const h = headingRect(at, headingSide(stage.goal, at));
          const pos = placeCommits(state, at);
          for (const tip of tipsOf(state)) {
            const p = pos[tip.commit]!;
            const w = tagWidth(tip.branch);
            const tag = {
              x: p.x - w / 2,
              y: p.y + tagY(at, tip.stack) - TAG_H / 2,
              w,
              h: TAG_H,
            };
            for (const r of [tag, ...crownRects(p, at.scale, false)]) {
              if (r.x < h.x + h.w && h.x < r.x + r.w && r.y < h.y + h.h && h.y < r.y + r.h)
                hits.push(`${stage.id} ${where} × ${tip.branch}`);
            }
          }
        }
      }
      expect(hits).toEqual([]);
    });
  }
});

describe('wrapMessage', () => {
  it('幅に入るならそのまま 1 行', () => {
    expect(wrapMessage('初期化', 120, 12.5)).toEqual(['初期化']);
  });
  it('入らなければ、ことばの切れ目で折る', () => {
    expect(wrapMessage('大きな作業 1', 70, 12.5)).toEqual(['大きな作業', '1']);
    expect(wrapMessage('ログインフォーム追加', 104, 12.5)).toEqual([
      'ログインフォーム',
      '追加',
    ]);
    expect(wrapMessage('feat/cart をマージ', 70, 12.5)).toEqual([
      'feat/cart',
      'をマージ',
    ]);
  });
  it('小さい字や長音で行を始めない', () => {
    expect(wrapMessage('クラッシュ修正', 55, 12.5)).toEqual(['クラッ', 'シュ修正']);
  });
  it('決めた行数にも入らなければ末尾を省く', () => {
    const lines = wrapMessage('とても長いコミットメッセージの例です', 50, 12.5, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);
  });
});

describe('文が葉・札・節に重ならない', () => {
  const hit = (a: Rect, b: Rect): number => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  };
  for (const [name, size, sample, slack] of [
    ['PC', { width: 699, height: 420 }, { width: 431, height: 420 }, 0],
    ['大きい画面', { width: 810, height: 620 }, { width: 500, height: 620 }, 0],
    ['スマホ', { width: 362, height: 412 }, { width: 362, height: 412 }, 0],
    // Safari は上下のバーで高さが縮む（390×844 の iPhone で 390×664 ほど）。
    // ここまで低いと触れ合いは避けきれないので、読める範囲（2 割）まで許す
    ['低いスマホ', { width: 362, height: 265 }, { width: 362, height: 265 }, 0.2],
    ['小さいスマホ', { width: 332, height: 241 }, { width: 332, height: 241 }, 0.2],
  ] as const) {
    for (const stage of stages) {
      it(`${name} ${stage.id}`, () => {
        const m = fitMetrics(frameOf(stage.initial, stage.goal), size, sample);
        for (const [which, st] of [
          ['始め', stage.initial],
          ['目標', stage.goal],
        ] as const) {
          const pos = placeCommits(st, m);
          const { labels, flips } = labelsFor(st, m, pos);
          const tips = tipsOf(st);
          const bad: string[] = [];
          const tagRect = (t: (typeof tips)[number]): Rect => {
            const p = pos[t.commit]!;
            const w = tagWidth(st.branches[t.branch]!.name);
            return { x: p.x - w / 2, y: p.y + tagY(m, t.stack) - TAG_H / 2, w, h: TAG_H };
          };
          for (const [id, label] of Object.entries(labels)) {
            const text = st.commits[id]!.message;
            const allow = label.box.w * label.box.h * slack;
            if (label.lines.some((l) => l.endsWith('…'))) bad.push(`${text}: 省略`);
            for (const t of tips) {
              if (hit(label.box, tagRect(t)) > 12 + allow) bad.push(`${text} × 札 ${t.branch}`);
              if (t.owner) {
                for (const r of crownRects(pos[t.commit]!, m.scale, flips.has(t.branch))) {
                  if (hit(label.box, r) > 60 + allow) bad.push(`${text} × 葉 ${t.branch}`);
                }
              }
            }
            for (const [other, p] of Object.entries(pos)) {
              const node = { x: p.x - 9, y: p.y - 9, w: 18, h: 18 };
              if (hit(label.box, node) > 8 + allow) bad.push(`${text} × 節 ${other}`);
            }
            for (const [other, l2] of Object.entries(labels)) {
              if (other !== id && hit(label.box, l2.box) > 12 + allow) bad.push(`${text} × 文 ${other}`);
            }
          }
          for (const a of tips) {
            for (const b of tips) {
              if (a.branch < b.branch && hit(tagRect(a), tagRect(b)) > TAG_H * 20 * slack) {
                bad.push(`札 ${a.branch} × 札 ${b.branch}`);
              }
            }
          }
          expect(bad, which).toEqual([]);
        }
      });
    }
  }
});

describe('origins — 新しいコミットがどこから来たか', () => {
  const st = stages.find((x) => x.id === 's-04')!.initial; // develop 3 個 / feature 2 個
  const head = (b: string) => st.branches[b]!.head;

  it('rebase は、載せ替える前のコミットを 1 つずつ指す', () => {
    const r = rebaseBranch(st, 'feature', 'develop');
    expect(r.ok).toBe(true);
    expect(new Set(Object.values(r.origins))).toEqual(new Set(['f1', 'f2']));
    expect(r.origins[r.newCommitId!]).toBe(head('feature'));
  });
  it('merge / cherry-pick / squash は、取り込む側の先端を指す', () => {
    for (const op of [mergeBranches, cherryPickBranch, squashMergeBranches]) {
      const r = op(st, 'feature', 'develop');
      expect(r.origins).toEqual({ [r.newCommitId!]: head('feature') });
    }
  });
  it('revert は、打ち消すコミットを指す', () => {
    const s17 = stages.find((x) => x.id === 's-17')!.initial;
    const r = revertBranch(s17, 'feature', 'main');
    expect(r.origins).toEqual({
      [r.newCommitId!]: s17.branches['feature']!.head,
    });
  });
});
