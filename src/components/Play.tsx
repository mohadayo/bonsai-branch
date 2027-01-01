import {
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from 'react';
import { Pot } from './art';
import { Bonsai, type DragInfo } from './Bonsai';
import { OpIcon } from './OpIcon';
import { useSize } from './useSize';
import { matchesTarget } from '../lib/dag';
import { centeredIn, fitMetrics, frameOf, type Metrics } from '../lib/layout';
import { applyOp, opInfo, OPS, OP_GROUPS, type Mode } from '../lib/ops';
import { headingSide } from '../lib/tree';
import type { BonsaiState, MergeResult, Stage } from '../types';

interface Step {
  readonly state: BonsaiState;
  readonly commands: ReadonlyArray<string>;
}

/** 解いている途中の盤面。ホームへ行っても、戻れば続きから遊べるように親が預かる */
export interface Draft extends Step {
  readonly stageId: string;
  readonly history: ReadonlyArray<Step>;
}

const NO_ORIGINS: Readonly<Record<string, string>> = {};

export interface PlayProps {
  stage: Stage;
  number: number;
  isLast: boolean;
  /** 前に解いたことがある */
  alreadyCleared: boolean;
  draft: Draft | null;
  onDraft: (draft: Draft | null) => void;
  onCleared: () => void;
  onNext: () => void;
  onHome: () => void;
}

/** 見本を開くまで、見本の場所に置いておく空の鉢 */
function EmptyPot({ metrics: m }: { metrics: Metrics }): ReactElement {
  return (
    <svg className="bonsai" viewBox={`0 0 ${m.width} ${m.height}`} aria-hidden="true">
      <Pot x={m.baseX} y={m.soilY} scale={m.scale} empty />
    </svg>
  );
}

/** 1 問ぶんの画面。問題が変わるたびに作り直されるので、前の問題の途中経過は残らない */
export function Play({
  stage,
  number,
  isLast,
  alreadyCleared,
  draft,
  onDraft,
  onCleared,
  onNext,
  onHome,
}: PlayProps): ReactElement {
  const [now, setNow] = useState<Step & { origins: Readonly<Record<string, string>> }>({
    state: draft?.state ?? stage.initial,
    commands: draft?.commands ?? [],
    origins: NO_ORIGINS,
  });
  const { state, commands } = now;
  // リセットも一手として積む。押し間違えても「一手戻す」で帰ってこられる
  const [history, setHistory] = useState<ReadonlyArray<Step>>(draft?.history ?? []);
  const [mode, setMode] = useState<Mode | null>(null);
  // ドラッグせずに遊ぶときの「いま選んである枝」
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragInfo | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [wasClearedBefore] = useState(alreadyCleared);

  const isCleared = useMemo(() => matchesTarget(state, stage.goal), [state, stage.goal]);
  const showSample = sampleOpen || isCleared;
  const nameOf = (b: string): string => state.branches[b]?.name ?? b;

  useEffect(() => {
    if (isCleared) onCleared();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCleared]);

  useEffect(() => {
    onDraft(
      isCleared || history.length === 0
        ? null
        : { stageId: stage.id, state, commands, history },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, history, isCleared]);

  // 成り立たなかった理由は、読み終わるころに消す
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // ---- 盤面の大きさ ----
  const [boardRef, board] = useSize<HTMLDivElement>();
  const [sampleRef, sample] = useSize<HTMLDivElement>();
  const frame = useMemo(() => frameOf(stage.initial, stage.goal), [stage]);
  const rows = useMemo(() => frameOf(state).rows, [state]);
  const metrics = useMemo(
    () => (board && sample ? fitMetrics(frame, board, sample, rows) : null),
    [frame, rows, board, sample],
  );
  const sampleMetrics = useMemo(
    () => (metrics && sample ? centeredIn(metrics, frame, sample) : null),
    [metrics, frame, sample],
  );

  // ---- 操作 ----
  // 下見で見せた結果と、放したときの結果を同じものにする（コミットの番号まで一致させる）
  const cache = useMemo(() => new Map<string, MergeResult>(), [state]);
  function resultOf(m: Mode, source: string, target: string): MergeResult {
    const key = `${m}|${source}|${target}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const made = applyOp(state, m, source, target);
    cache.set(key, made);
    return made;
  }

  const source = drag?.source ?? picked;
  const over = drag ? drag.over : (focused ?? hovered);
  const target = source && over && over !== source ? over : null;
  const candidate =
    !isCleared && mode && source && target ? resultOf(mode, source, target) : null;

  function commit(step: Step, origins: Readonly<Record<string, string>>): void {
    setHistory((h) => [...h, { state, commands }]);
    setNow({ ...step, origins });
  }

  function move(from: string, to: string): void {
    if (isCleared || from === to) return;
    if (!mode) {
      // 先に枝を重ねた人には、選んだ枝を覚えたまま操作を選んでもらう
      setPicked(from);
      setNotice({ text: '先に、下から操作を選んでください' });
      return;
    }
    setPicked(null);
    const result = resultOf(mode, from, to);
    if (!result.ok) {
      setNotice({
        text: result.reason ?? `${nameOf(from)} と ${nameOf(to)} では ${mode} できません`,
      });
      return;
    }
    setNotice(null);
    commit({ state: result.state, commands: [...commands, result.command] }, result.origins);
  }

  // 1 回目で動かす枝を、2 回目で相手を選ぶ。タップでもキーボードでも同じ手順になる
  function pick(branch: string): void {
    if (isCleared) return;
    setNotice(null);
    if (picked === null) setPicked(branch);
    else if (picked === branch) setPicked(null);
    else move(picked, branch);
  }

  function chooseMode(m: Mode): void {
    if (isCleared) return;
    setMode(m);
    setNotice(null);
  }

  function undo(): void {
    const prev = history[history.length - 1];
    if (!prev) return;
    setNow({ ...prev, origins: NO_ORIGINS });
    setHistory((h) => h.slice(0, -1));
    setNotice(null);
    setPicked(null);
  }

  function restart(): void {
    if (state !== stage.initial) setHistory((h) => [...h, { state, commands }]);
    setNow({ state: stage.initial, commands: [], origins: NO_ORIGINS });
    setNotice(null);
    setPicked(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        setPicked(null);
        setHintOpen(false);
        return;
      }
      if (e.altKey) return;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        undo();
        return;
      }
      if (e.metaKey || e.ctrlKey) return;
      if (e.key === 'r' || e.key === 'R') restart();
      const op = OPS[Number(e.key) - 1];
      if (op) chooseMode(op.mode);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ヒントは外側を押しても閉じる
  useEffect(() => {
    if (!hintOpen) return;
    const onDown = (e: PointerEvent): void => {
      if (!(e.target as Element).closest('.hint-wrap')) setHintOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [hintOpen]);

  // ---- 案内 ----
  function guide(): { kind: 'plain' | 'preview' | 'refuse'; text: string; command?: string } {
    if (candidate && mode && source && target) {
      return candidate.ok
        ? {
            kind: 'preview',
            text: opInfo(mode).sentence(nameOf(source), nameOf(target)),
            command: candidate.command,
          }
        : {
            kind: 'refuse',
            text:
              candidate.reason ??
              `${nameOf(source)} と ${nameOf(target)} では ${mode} できません`,
          };
    }
    if (notice) return { kind: 'refuse', text: notice.text };
    if (!mode) {
      return {
        kind: 'plain',
        text: source
          ? `${nameOf(source)} を選んでいます。次に、下から操作を選んでください`
          : 'お題に合う操作を、下から選んでください',
      };
    }
    if (!source) {
      return { kind: 'plain', text: '動かす枝の先をつかんで、相手の枝の先に重ねてください' };
    }
    return { kind: 'plain', text: `${nameOf(source)} をどの枝に重ねますか` };
  }
  const message = guide();
  const lesson = isLast
    ? '20 鉢ぜんぶ、立派に育ちました。「どの操作を選ぶか」で迷う場面は、だいぶ減っているはずです。'
    : stage.lesson;

  return (
    <div className={`play${isCleared ? ' is-cleared' : ''}`}>
      <section className="prompt">
        <div className="prompt-text">
          <p className="meta">
            <span>{stage.chapter}</span>
            {wasClearedBefore && !isCleared && <span className="meta-cleared">クリア済み</span>}
          </p>
          <h2 className="t">{stage.title}</h2>
          <p className="d">{stage.description}</p>
        </div>
        <div className="hint-wrap">
          <button
            type="button"
            className="btn"
            aria-expanded={hintOpen}
            aria-controls="hint"
            onClick={() => setHintOpen((v) => !v)}
          >
            ヒント
          </button>
          {/* 考え方 → 操作の順。先に判断基準を読ませ、操作は区切りの下に置く */}
          {hintOpen && (
            <div id="hint" className="hint">
              <p>{stage.idea}</p>
              <p className="hint-move">{stage.hint}</p>
            </div>
          )}
        </div>
      </section>

      <main className={`stand${sampleOpen ? ' sample-open' : ''}`}>
        {/* キーボードと読み上げの入口。SVG の図形に役割を持たせても環境によって
            読まれないので、本物のボタンをここに置く。見た目は隠し、フォーカス中の枝は
            盤面の札に輪を出して示す */}
        <div className="sr-only">
          {state.branchOrder.map((b) => (
            <button
              key={b}
              type="button"
              disabled={isCleared}
              aria-pressed={picked === b}
              onClick={() => pick(b)}
              onFocus={() => setFocused(b)}
              onBlur={() => setFocused(null)}
            >
              {picked === b
                ? `${nameOf(b)} の先端（選択中。相手の枝を選ぶと操作します）`
                : `${nameOf(b)} の先端を選ぶ`}
            </button>
          ))}
        </div>

        <div className="now" ref={boardRef}>
          {metrics && (
            <Bonsai
              state={state}
              metrics={metrics}
              label="いまの盆栽。枝の先を選んで操作する"
              showMessages
              origins={now.origins}
              preview={candidate?.ok ? candidate.state : null}
              refused={candidate && !candidate.ok ? target : null}
              interactive={!isCleared}
              blooming={isCleared}
              picked={picked}
              focused={focused}
              onPick={pick}
              onHover={setHovered}
              onDrag={setDrag}
              onDrop={move}
            />
          )}
          {metrics && (
            <span className={`stand-label at-${headingSide(stage.goal, metrics)}`}>
              いま
            </span>
          )}
        </div>

        <div className="sample" ref={sampleRef}>
          {sampleMetrics &&
            (showSample ? (
              <Bonsai state={stage.goal} metrics={sampleMetrics} label="見本の盆栽" />
            ) : (
              <EmptyPot metrics={sampleMetrics} />
            ))}
          {showSample && sampleMetrics && (
            <span className={`stand-label at-${headingSide(stage.goal, sampleMetrics)}`}>
              見本
            </span>
          )}
        </div>
        <button
          type="button"
          className="sample-tag"
          aria-pressed={sampleOpen}
          onClick={() => setSampleOpen((v) => !v)}
        >
          {sampleOpen ? '見本を隠す' : '見本を見る'}
        </button>
      </main>

      {/* 読み上げはここから。クリアの瞬間に現れた枠は読まれないことがあるので、ずっと置いておく */}
      <p className="sr-only" role="status">
        {isCleared
          ? `${isLast ? '全問クリア' : '正解'}。${commands.join('、')}。${lesson}`
          : `${message.text}${message.command ? `。${message.command}` : ''}`}
      </p>
      <p className={`guide guide-${message.kind}`} aria-hidden="true">
        {!isCleared && (
          <>
            <span className="guide-text">{message.text}</span>
            {message.command && <code className="guide-cmd">{message.command}</code>}
          </>
        )}
      </p>

      {isCleared ? (
        <section className="result">
          <div className="result-head">
            <p className="result-mark">{isLast ? '全問クリア' : '正解'}</p>
            <ol className="result-cmds">
              {commands.map((c, i) => (
                <li key={i}>
                  <code>{c}</code>
                </li>
              ))}
            </ol>
          </div>
          <p className="result-lesson">
            {lesson}
          </p>
          <div className="result-next">
            <button type="button" className="btn" onClick={undo}>
              一手戻す
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={isLast ? onHome : onNext}
              // Enter で解いた指がまだ離れていないうちに、次の問へ進まないようにする
              onKeyDown={(e) => {
                if (e.repeat) e.preventDefault();
              }}
              autoFocus
            >
              {isLast ? '棚を見る' : '次の問へ'}
            </button>
          </div>
        </section>
      ) : (
        <section className="tools" aria-label={`${number} 問目の操作`}>
          {OP_GROUPS.map((g) => (
            <div key={g.label} className="tool-group" role="group" aria-label={g.label}>
              <p className="tool-label">{g.label}</p>
              <div className="tool-row">
                {g.ops.map((op) => (
                  <button
                    key={op.mode}
                    type="button"
                    className={`tool tool-${op.mode}`}
                    aria-pressed={mode === op.mode}
                    onClick={() => chooseMode(op.mode)}
                  >
                    <OpIcon mode={op.mode} />
                    <span className="tool-name">{op.mode}</span>
                    <span className="tool-gloss">{op.gloss}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {/* git の reset と紛れないよう、盤面側の 2 つは git の語を避けた名前にする */}
          <div className="tool-side">
            <button type="button" className="btn" onClick={undo} disabled={history.length === 0}>
              一手戻す
            </button>
            <button
              type="button"
              className="btn"
              onClick={restart}
              disabled={state === stage.initial}
            >
              最初から
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
