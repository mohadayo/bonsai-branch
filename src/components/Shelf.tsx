import { useState, type ReactElement } from 'react';
import { Foliage, GLAZES, Pot, Wood, type Glaze } from './art';
import { fitPlain, frameOf, placeCommits, type Metrics } from '../lib/layout';
import { joinsOf, limbsOf, rootOf, tipsOf } from '../lib/tree';
import { branchShape, joinLine, trunkShape } from '../lib/wood';
import { tonesOf } from '../palette';
import { stages, tiers } from '../stages';
import type { BonsaiState } from '../types';

/** 棚に置く 1 鉢の絵の大きさ */
const W = 116;
const H = 158;
/** 鉢は左寄りに置く。枝はどの問題でも右へ伸びるので、絵として釣り合う */
const POT_X = 38;
const SCALE = 0.52;

/** 鉢の色。隣どうしで重ならないように並べる。答えとは関係がない */
const GLAZE_ORDER = ['shudei', 'ruri', 'hakuji', 'ame', 'seiji', 'shinsha'];

function glazeOf(index: number): Glaze {
  // 段ごとに 1 つずらして、上下の段でも同じ色が並ばないようにする
  const shift = index < 6 ? 0 : index < 12 ? 2 : 4;
  return GLAZES[GLAZE_ORDER[(index + shift) % GLAZE_ORDER.length]!]!;
}

const EMPTY: Metrics = {
  ...fitPlain({ cols: 1, rows: 1 }, { width: W, height: H }, { x: POT_X, top: 40 }, SCALE),
  baseX: POT_X,
};

function metricsOf(state: BonsaiState): Metrics {
  const frame = frameOf(state);
  const fitted = fitPlain(
    frame,
    { width: W, height: H },
    { x: POT_X, top: 62 * SCALE + 2 },
    SCALE,
  );
  return {
    ...fitted,
    baseX: POT_X,
    colW: Math.min(30, (W - POT_X - 26) / Math.max(1, frame.cols - 1)),
    // 低い木は低いまま見せる。高さの違いが、棚に並んだときの見どころになる
    rowH: Math.min(25, fitted.rowH),
  };
}

/** 解いた問題の、完成形の小さな盆栽 */
function MiniBonsai({
  state,
  glaze,
}: {
  state: BonsaiState;
  glaze: Glaze;
}): ReactElement {
  const m = metricsOf(state);
  const at = placeCommits(state, m);
  const root = rootOf(state);
  const tonesFor = (branch: string) => tonesOf(state.branches[branch]?.color);
  const limbs = limbsOf(state).sort(
    (a, b) => Number(a.from === null) - Number(b.from === null),
  );
  return (
    <>
      {limbs.map((limb) => {
        const nodes = limb.commits.map((id) => at[id]!);
        const shape = limb.from
          ? branchShape(at[limb.from]!, nodes, m.scale)
          : trunkShape({ x: nodes[0]!.x - 2, y: m.soilY + 2 }, nodes, m.scale);
        return <Wood key={limb.key} shape={shape} tones={tonesFor(limb.branch)} />;
      })}
      {joinsOf(state).map((j) => (
        <path
          key={j.key}
          d={joinLine(at[j.from]!, at[j.to]!)}
          className="join"
          stroke={tonesFor(j.fromBranch).woodLight}
          strokeWidth={2.4}
        />
      ))}
      <Pot x={root ? at[root.id]!.x : POT_X} y={m.soilY} scale={SCALE} glaze={glaze} />
      {tipsOf(state)
        .filter((t) => t.owner)
        .map((t) => {
          const p = at[t.commit]!;
          return (
            <g key={t.branch} transform={`translate(${p.x}, ${p.y})`}>
              <Foliage
                tones={tonesFor(t.branch)}
                scale={SCALE}
                flip={state.branchOrder.indexOf(t.branch) > 0}
              />
            </g>
          );
        })}
    </>
  );
}

/** 次に解く問題の芽 */
function Sprout(): ReactElement {
  return (
    <g transform={`translate(${POT_X}, ${EMPTY.soilY})`}>
      <path
        d="M 0 2 Q -1.5 -9 0.5 -19"
        stroke="#6d8763"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
      />
      <path d="M 0.5 -18 Q -4 -29 -16 -29 Q -13 -18 0.5 -18 Z" fill="#6d8f55" />
      <path d="M 0.5 -18 Q 5 -33 18 -32 Q 15 -19 0.5 -18 Z" fill="#86a868" />
    </g>
  );
}

export function Shelf({
  cleared,
  maxUnlocked,
  onOpen,
}: {
  cleared: ReadonlySet<string>;
  maxUnlocked: number;
  onOpen: (index: number) => void;
}): ReactElement {
  const [pointed, setPointed] = useState<number | null>(null);
  let first = 0;
  return (
    <section className="shelf" aria-label="盆栽の棚。20 問">
      {tiers.map((tier) => {
        const from = first;
        first += tier.size;
        return (
          <div key={tier.name} className="tier">
            <h2 className="tier-name">{tier.name}</h2>
            <ol className={`tier-row of-${tier.size}`}>
              {stages.slice(from, first).map((stage, i) => {
                const index = from + i;
                const done = cleared.has(stage.id);
                const open = index <= maxUnlocked;
                const kind = done ? 'done' : open ? 'next' : 'empty';
                const glaze = open ? glazeOf(index) : GLAZES['suyaki']!;
                return (
                  <li key={stage.id}>
                    <button
                      type="button"
                      className={`pot pot-${kind}`}
                      disabled={!open}
                      onClick={() => onOpen(index)}
                      onPointerEnter={() => open && setPointed(index)}
                      onPointerLeave={() => setPointed(null)}
                      onFocus={() => setPointed(index)}
                      onBlur={() => setPointed(null)}
                      aria-label={
                        open
                          ? `${index + 1} 問目。${stage.title}${done ? '。クリア済み' : '。次の問題'}`
                          : `${index + 1} 問目。前の問題を解くと開きます`
                      }
                    >
                      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                        {done ? (
                          <MiniBonsai state={stage.goal} glaze={glaze} />
                        ) : (
                          <>
                            {open && <Sprout />}
                            <Pot
                              x={POT_X}
                              y={EMPTY.soilY}
                              scale={SCALE}
                              glaze={glaze}
                              empty={!open}
                            />
                          </>
                        )}
                      </svg>
                      <span className="pot-board">
                        <span className="pot-num">{index + 1}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
      <p className="shelf-note" aria-hidden="true">
        {pointed === null
          ? '鉢を押すと、その問題が開きます'
          : `${pointed + 1} 問目　${stages[pointed]!.title}`}
      </p>
    </section>
  );
}
