import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactElement,
} from 'react';
import { hashOf } from '../lib/dag';
import {
  lineHeight,
  placeCommits,
  HASH_SIZE,
  type Label,
  type Metrics,
  type Pos,
} from '../lib/layout';
import {
  joinsOf,
  labelsFor,
  limbsOf,
  rootOf,
  tagWidth,
  tagY,
  tipsOf,
  type Tip,
} from '../lib/tree';
import { branchShape, joinLine, trunkShape } from '../lib/wood';
import { tonesOf, type Tones } from '../palette';
import {
  Blossom,
  BLOSSOM_SPOTS,
  Foliage,
  Knot,
  NameTag,
  Pot,
  Wood,
  type Glaze,
} from './art';
import { useGrowth } from './useGrowth';
import type { BonsaiState, Commit } from '../types';

const NO_ORIGINS: Readonly<Record<string, string>> = {};
/** 節の中心からこの距離までは、その枝を押した・重ねたとみなす */
const HIT_R = 44;

/** 節・葉・札を含む、その枝の先を指せる範囲 */
function zoneOf(tip: Tip, name: string, head: Pos, m: Metrics): {
  tag: { x: number; y: number; w: number; h: number };
  body: { x: number; y: number; w: number; h: number } | null;
} {
  const off = tagY(m, tip.stack);
  const w = Math.max(HIT_R * 2, tagWidth(name) + 12);
  const tag = { x: head.x - w / 2, y: head.y + off - 12.5, w, h: 25 };
  const top = head.y + tagY(m, 0) + 12.5;
  return {
    tag,
    body: tip.owner
      ? {
          x: head.x - HIT_R,
          y: top,
          w: HIT_R * 2,
          h: head.y + 30 - top,
        }
      : null,
  };
}

function inside(r: { x: number; y: number; w: number; h: number }, p: Pos): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function Message({
  commit,
  label,
  m,
}: {
  commit: Commit;
  label: Label;
  m: Metrics;
}): ReactElement {
  const lineH = lineHeight(m);
  const rows = label.lines.length + (label.hash ? 1 : 0);
  const top = -((rows - 1) * lineH) / 2 + m.textSize * 0.36;
  const left = label.side === 'left';
  return (
    <g
      transform={`translate(${left ? -m.textGap : m.textGap}, ${label.dy})`}
      textAnchor={left ? 'end' : 'start'}
      pointerEvents="none"
      className="msg"
    >
      {label.lines.map((line, i) => (
        <text key={i} y={top + i * lineH} className="msg-text" fontSize={m.textSize}>
          {line}
        </text>
      ))}
      {label.hash && (
        <text
          y={top + label.lines.length * lineH}
          className="msg-hash"
          fontSize={HASH_SIZE}
        >
          {hashOf(commit.id)}
        </text>
      )}
    </g>
  );
}

export interface DragInfo {
  readonly source: string;
  readonly over: string | null;
}

export interface BonsaiProps {
  state: BonsaiState;
  metrics: Metrics;
  label: string;
  showMessages?: boolean;
  /** 新しいコミット → もとのコミット */
  origins?: Readonly<Record<string, string>>;
  /** 操作したらこうなる、の下見。今の木に重ねてうすく描く */
  preview?: BonsaiState | null;
  glaze?: Glaze;
  /** 枝先ごとに咲かせる花の数 */
  blossoms?: Readonly<Record<string, number>>;
  blooming?: boolean;
  interactive?: boolean;
  picked?: string | null;
  focused?: string | null;
  /** 重ねても成り立たない相手 */
  refused?: string | null;
  onPick?: (branch: string) => void;
  onHover?: (branch: string | null) => void;
  onDrag?: (info: DragInfo | null) => void;
  onDrop?: (source: string, target: string) => void;
}

export function Bonsai({
  state,
  metrics: m,
  label,
  showMessages = false,
  origins = NO_ORIGINS,
  preview = null,
  glaze,
  blossoms,
  blooming = false,
  interactive = false,
  picked = null,
  focused = null,
  refused = null,
  onPick,
  onHover,
  onDrag,
  onDrop,
}: BonsaiProps): ReactElement {
  const placed = useMemo(() => placeCommits(state, m), [state, m]);
  const growth = useGrowth(state, placed, m, origins);
  const limbs = useMemo(() => limbsOf(state), [state]);
  const joins = useMemo(() => joinsOf(state), [state]);
  const tips = useMemo(() => tipsOf(state), [state]);
  const labels = useMemo(() => labelsFor(state, m, placed), [state, m, placed]);
  const root = rootOf(state);
  const tonesFor = (branch: string): Tones => tonesOf(state.branches[branch]?.color);
  const nameOf = (branch: string): string => state.branches[branch]?.name ?? branch;

  // ---- つかむ・押す ----
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<{
    id: number;
    source: string;
    startX: number;
    startY: number;
    slop: number;
    dragging: boolean;
  } | null>(null);
  const [drag, setDrag] = useState<(DragInfo & { at: Pos; touch: boolean }) | null>(null);

  function endPress(): void {
    press.current = null;
    setDrag(null);
    onDrag?.(null);
  }

  // つかんでいる間に盤面が変わったら（キーで一手戻したとき等）、つかんだ枝を放す
  useEffect(() => {
    if (press.current) endPress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, interactive]);

  // 枝に触れた指だけ、画面のスクロールに取られないようにする。
  // CSS の touch-action は SVG の中の図形に効かないブラウザがあるので、ここで止める
  const branchAtRef = useRef(branchAt);
  useEffect(() => {
    branchAtRef.current = branchAt;
  });
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !interactive) return;
    const onStart = (e: TouchEvent): void => {
      const finger = e.changedTouches[0];
      if (finger && e.cancelable && branchAtRef.current(pointAt(finger))) {
        e.preventDefault();
      }
    };
    const onMove = (e: TouchEvent): void => {
      if (press.current && e.cancelable) e.preventDefault();
    };
    svg.addEventListener('touchstart', onStart, { passive: false });
    svg.addEventListener('touchmove', onMove, { passive: false });
    return () => {
      svg.removeEventListener('touchstart', onStart);
      svg.removeEventListener('touchmove', onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive, m]);

  function pointAt(e: { clientX: number; clientY: number }): Pos {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * m.width,
      y: ((e.clientY - r.top) / r.height) * m.height,
    };
  }

  function branchAt(p: Pos): string | null {
    let best: string | null = null;
    let bestD = Infinity;
    for (const tip of tips) {
      // 伸びている途中なら、いま見えている位置でも押せるようにする
      for (const head of [placed[tip.commit], growth.heads[tip.branch]]) {
        if (!head) continue;
        const zone = zoneOf(tip, nameOf(tip.branch), head, m);
        const d = Math.hypot(p.x - head.x, p.y - head.y);
        // 札は葉や節より優先する。隣の札と範囲が重なるときは、近いほうを取る
        const onTag = inside(zone.tag, p);
        const onBody = zone.body !== null && (inside(zone.body, p) || d <= HIT_R);
        if (!onTag && !onBody) continue;
        const rank = onTag ? Math.abs(p.x - head.x) - 1000 : d;
        if (rank < bestD) {
          best = tip.branch;
          bestD = rank;
        }
      }
    }
    return best;
  }

  function handleDown(e: PointerEvent<SVGSVGElement>): void {
    if (!interactive || e.button !== 0 || !e.isPrimary) return;
    const source = branchAt(pointAt(e));
    if (!source) return;
    // 画面の外で放しても、放したことが必ずここに届く
    svgRef.current?.setPointerCapture(e.pointerId);
    press.current = {
      id: e.pointerId,
      source,
      startX: e.clientX,
      startY: e.clientY,
      slop: e.pointerType === 'mouse' ? 4 : 9,
      dragging: false,
    };
  }

  function handleMove(e: PointerEvent<SVGSVGElement>): void {
    if (!interactive) return;
    const p = press.current;
    const at = pointAt(e);
    if (!p) {
      if (e.pointerType === 'mouse') onHover?.(branchAt(at));
      return;
    }
    if (e.pointerId !== p.id) return;
    if (!p.dragging) {
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < p.slop) return;
      p.dragging = true;
    }
    const found = branchAt(at);
    const over = found === p.source ? null : found;
    setDrag({ source: p.source, over, at, touch: e.pointerType !== 'mouse' });
    onDrag?.({ source: p.source, over });
  }

  function handleUp(e: PointerEvent<SVGSVGElement>): void {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    const at = branchAt(pointAt(e));
    endPress();
    // 少しずれても、同じ枝の上で放したなら「押した」とみなす
    if (!p.dragging || at === p.source) onPick?.(p.source);
    else if (at) onDrop?.(p.source, at);
  }

  // ---- 下見 ----
  const ghost = useMemo(() => {
    if (!preview) return null;
    const pos = placeCommits(preview, m);
    const added = Object.values(preview.commits).filter((c) => !state.commits[c.id]);
    const gone = new Set(
      Object.keys(state.commits).filter((id) => !preview.commits[id]),
    );
    const movedTips = tipsOf(preview).filter(
      (t) => preview.branches[t.branch]?.head !== state.branches[t.branch]?.head,
    );
    return { pos, added, gone, movedTips, labels: labelsFor(preview, m, pos).labels };
  }, [preview, state, m]);

  const fading = (ids: ReadonlyArray<string>): boolean =>
    ghost !== null && ids.every((id) => ghost.gone.has(id));
  const flipped = (branch: string): boolean => labels.flips.has(branch);

  const rootPos = root ? growth.wood[root.id] : undefined;

  return (
    <svg
      ref={svgRef}
      className={`bonsai${interactive ? ' bonsai-live' : ''}${drag ? ' bonsai-dragging' : ''}`}
      viewBox={`0 0 ${m.width} ${m.height}`}
      role={interactive ? 'group' : 'img'}
      aria-label={label}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={endPress}
      onLostPointerCapture={() => {
        if (press.current) endPress();
      }}
      onPointerLeave={() => onHover?.(null)}
    >
      {/* 脇枝 → 幹の順。幹を上に重ねると、枝の付け根がきれいに隠れる */}
      {limbs
        .slice()
        .sort((a, b) => Number(a.from === null) - Number(b.from === null))
        .map((limb) => {
          const nodes = limb.commits
            .map((id) => growth.wood[id])
            .filter((p): p is Pos => p !== undefined);
          if (nodes.length === 0) return null;
          const from = limb.from
            ? (growth.forks[limb.commits[0]!] ?? growth.wood[limb.from])
            : null;
          const shape = from
            ? branchShape(from, nodes, m.scale)
            : trunkShape(
                { x: nodes[0]!.x - 3 * m.scale, y: m.soilY + 2 },
                nodes,
                m.scale,
              );
          return (
            <g key={limb.key} opacity={fading(limb.commits) ? 0.22 : 1}>
              <Wood shape={shape} tones={tonesFor(limb.branch)} />
            </g>
          );
        })}

      {joins.map((j) => {
        const from = growth.wood[j.from];
        const to = growth.wood[j.to];
        if (!from || !to) return null;
        return (
          <path
            key={j.key}
            d={joinLine(from, to)}
            className="join"
            stroke={tonesFor(j.fromBranch).woodLight}
            strokeWidth={4.5 * m.scale}
          />
        );
      })}

      {rootPos && (
        <Pot x={rootPos.x} y={m.soilY} scale={m.scale} glaze={glaze} />
      )}

      {tips
        .filter((t) => t.owner)
        .map((t) => {
          const p = growth.heads[t.branch];
          if (!p) return null;
          const count = blooming ? BLOSSOM_SPOTS.length : (blossoms?.[t.branch] ?? 0);
          return (
            <g
              key={`leaf-${t.branch}`}
              transform={`translate(${p.x}, ${p.y})`}
              opacity={fading([t.commit]) ? 0.22 : 1}
              pointerEvents="none"
            >
              <Foliage tones={tonesFor(t.branch)} scale={m.scale} flip={flipped(t.branch)} />
              {count > 0 && (
                <g transform={`scale(${flipped(t.branch) ? -m.scale : m.scale}, ${m.scale})`}>
                  {BLOSSOM_SPOTS.slice(0, count).map(([x, y, size], i) => (
                    <g
                      key={i}
                      className={blooming ? 'bloom-in' : undefined}
                      style={{
                        transformOrigin: `${x}px ${y}px`,
                        animationDelay: `${0.35 + i * 0.07}s`,
                      }}
                    >
                      <Blossom x={x} y={y} size={size} />
                    </g>
                  ))}
                </g>
              )}
            </g>
          );
        })}

      {Object.values(state.commits).map((c) => {
        const p = growth.nodes[c.id];
        if (!p) return null;
        return (
          <g
            key={c.id}
            data-commit={c.id}
            transform={`translate(${p.x}, ${p.y})`}
            opacity={ghost?.gone.has(c.id) ? 0.3 : 1}
          >
            <Knot
              tones={tonesFor(c.branch)}
              isMerge={c.parents.length > 1}
              isHead={tips.some((t) => t.commit === c.id)}
              scale={m.scale}
            />
            {showMessages && labels.labels[c.id] && (
              <Message commit={c} label={labels.labels[c.id]!} m={m} />
            )}
          </g>
        );
      })}

      {tips.map((t) => {
        const p = growth.heads[t.branch];
        if (!p) return null;
        const off = tagY(m, t.stack);
        const isPicked = picked === t.branch || drag?.source === t.branch;
        const isOver = drag?.over === t.branch;
        const w = tagWidth(nameOf(t.branch));
        return (
          <g
            key={`tag-${t.branch}`}
            data-tip={t.branch}
            transform={`translate(${p.x}, ${p.y + off})`}
            opacity={fading([t.commit]) ? 0.35 : 1}
          >
            {/* キーボードの現在地。フォーカス自体は盤面の外のボタンにある */}
            {focused === t.branch && (
              <rect x={-w / 2 - 5} y={-15.5} width={w + 10} height={31} rx={6} className="ring-focus" />
            )}
            {(isPicked || isOver) && (
              <rect
                x={-w / 2 - 3}
                y={-13.5}
                width={w + 6}
                height={27}
                rx={5}
                className={refused === t.branch ? 'ring-refused' : 'ring-picked'}
              />
            )}
            <NameTag name={nameOf(t.branch)} tones={tonesFor(t.branch)} />
          </g>
        );
      })}

      {ghost && preview && (
        <g className="ghost" pointerEvents="none">
          {ghost.added.map((c) => {
            const to = ghost.pos[c.id];
            if (!to) return null;
            return c.parents.map((pid) => {
              const from = ghost.pos[pid];
              return from ? (
                <path
                  key={`${pid}-${c.id}`}
                  d={joinLine(from, to)}
                  className="ghost-line"
                  stroke={tonesFor(c.branch).mark}
                />
              ) : null;
            });
          })}
          {ghost.added.map((c) => {
            const p = ghost.pos[c.id];
            if (!p) return null;
            return (
              <g key={c.id} transform={`translate(${p.x}, ${p.y})`}>
                <circle r={9} className="ghost-node" stroke={tonesFor(c.branch).mark} />
                {ghost.labels[c.id] && (
                  <Message commit={c} label={ghost.labels[c.id]!} m={m} />
                )}
              </g>
            );
          })}
          {/* 先端が動くだけの操作（reset）は、札の行き先を見せないと何も起きないように見える */}
          {ghost.added.length === 0 &&
            ghost.movedTips.map((t) => {
              const p = ghost.pos[t.commit];
              if (!p) return null;
              const off = tagY(m, t.stack);
              return (
                <g key={t.branch} transform={`translate(${p.x}, ${p.y + off})`}>
                  <NameTag name={nameOf(t.branch)} tones={tonesFor(t.branch)} />
                </g>
              );
            })}
        </g>
      )}

      {interactive &&
        tips.map((t) => {
          const head = placed[t.commit];
          if (!head) return null;
          const zone = zoneOf(t, nameOf(t.branch), head, m);
          return (
            <g key={`zone-${t.branch}`} className="zone" data-zone={t.branch}>
              {zone.body && (
                <rect x={zone.body.x} y={zone.body.y} width={zone.body.w} height={zone.body.h} />
              )}
              <rect x={zone.tag.x} y={zone.tag.y} width={zone.tag.w} height={zone.tag.h} />
            </g>
          );
        })}

      {drag && (
        <g transform={`translate(${drag.at.x}, ${drag.at.y})`} pointerEvents="none" data-dragging>
          <Knot tones={tonesFor(drag.source)} isMerge={false} isHead scale={1.1} />
          {/* 指で動かすときは、指に隠れない上側に名前を出す */}
          <g transform={`translate(0, ${drag.touch ? -46 : 24})`}>
            <NameTag name={nameOf(drag.source)} tones={tonesFor(drag.source)} />
          </g>
        </g>
      )}
    </svg>
  );
}
