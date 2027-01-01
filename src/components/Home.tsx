import { useMemo, type ReactElement } from 'react';
import { Bonsai } from './Bonsai';
import { BLOSSOM_SPOTS } from './art';
import { useSize } from './useSize';
import { heroState } from '../heroState';
import { fitPlain, frameOf } from '../lib/layout';
import { bloomCountFor } from '../lib/progress';
import { OPS } from '../lib/ops';
import { stages } from '../stages';

const HERO_FRAME = frameOf(heroState);
const HERO_TIPS = heroState.branchOrder;
const HERO_SPOTS = HERO_TIPS.length * BLOSSOM_SPOTS.length;

export function Home({
  cleared,
  stageIndex,
  maxUnlocked,
  onOpen,
}: {
  cleared: ReadonlySet<string>;
  stageIndex: number;
  maxUnlocked: number;
  onOpen: (index: number) => void;
}): ReactElement {
  const [treeRef, size] = useSize<HTMLDivElement>();
  const metrics = useMemo(
    () =>
      size
        ? fitPlain(HERO_FRAME, size, { x: 78, top: 104 }, 1.15)
        : null,
    [size],
  );
  const allCleared = cleared.size === stages.length;
  // 解いた数だけ、3 つの枝先に順に花が付く。全問解くと満開
  const blossoms = useMemo(() => {
    const n = bloomCountFor(cleared.size, stages.length, HERO_SPOTS);
    const out: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const b = HERO_TIPS[i % HERO_TIPS.length]!;
      out[b] = (out[b] ?? 0) + 1;
    }
    return out;
  }, [cleared.size]);

  return (
    <main className="home">
      <div className="hero">
        <div className="home-tree" ref={treeRef} aria-hidden="true">
          {metrics && (
            <Bonsai state={heroState} metrics={metrics} label="盆栽" blossoms={blossoms} />
          )}
        </div>
        {/* 盆栽展では、木の手前に札が置かれる */}
        <div className="plate">
          <p className="plate-name">盆栽を育てる気分で、git に慣れる</p>
          <p className="plate-desc">
            PR を取り込む、こじれたブランチを整える、間違いを巻き戻す。
            現場でよくある git のシーンを、コマンドを打たずに手で覚える 20 問。
          </p>
          <p className="plate-ops">{OPS.map((o) => o.mode).join('、')}</p>
          <div className="home-cta">
            <button
              type="button"
              className="btn primary"
              onClick={() => onOpen(allCleared ? 0 : maxUnlocked)}
            >
              {allCleared
                ? '1 問目からもう一度'
                : cleared.size > 0
                  ? `続きから（${maxUnlocked + 1} 問目）`
                  : 'はじめる'}
            </button>
            {stageIndex !== maxUnlocked && !allCleared && (
              <button type="button" className="btn quiet" onClick={() => onOpen(stageIndex)}>
                {stageIndex + 1} 問目を開く
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
