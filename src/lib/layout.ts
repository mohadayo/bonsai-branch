import { computeGenerations } from './dag';
import type { BonsaiState } from '../types';

/**
 * 盤面の配置。「枝 = 横の列 / 世代 = 縦の段」で、根元は左下に固定する。
 *
 * 単位は画面の px そのもの（viewBox を枠の実寸に合わせて使う）。拡大縮小をはさまないので、
 * 文字はどの幅でも指定した大きさのまま読める。
 *
 * 間隔は盤面の今の状態からではなく、問題ごとの枠（始めと目標の大きいほう）から決める。
 * 操作のたびに計算し直すと、手を出すたびに木全体が動いてしまう。
 */

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Frame {
  /** 枝の本数 */
  readonly cols: number;
  /** いちばん上の段（根元が 0） */
  readonly rows: number;
}

export interface Metrics extends Size {
  readonly colW: number;
  readonly rowH: number;
  /** 1 列目（幹）の x */
  readonly baseX: number;
  /** 根元の節の y */
  readonly rootY: number;
  /** 土の面の y */
  readonly soilY: number;
  /** 葉や札などの飾りの倍率 */
  readonly scale: number;
  readonly textSize: number;
  /** 節の中心から文の書き出しまで。幹が太いほど離す */
  readonly textGap: number;
}

export interface Pos {
  readonly x: number;
  readonly y: number;
}

/** 遊んでいるうちに枠より高く伸びたときの下限。読みにくくはなるが、画面の外へは出さない */
const MIN_ROW_H = 14;
const MIN_SCALE = 0.5;
// 木の大きさ 1 のときの寸法
/** 節から葉のてっぺんまで */
const CROWN = 60;
/** 根元の節から土まで */
const ROOT_TO_SOIL = 22;
/** 土から鉢の脚の下まで */
export const POT_DEPTH = 36;
export const POT_HALF_W = 58;
/** 鉢の脚を置く高さ（盤面の下端から）。卓の厚みの中ほど */
const FOOT = 11;

export function frameOf(...states: ReadonlyArray<BonsaiState>): Frame {
  let cols = 1;
  let rows = 1;
  for (const st of states) {
    cols = Math.max(cols, st.branchOrder.length);
    for (const g of Object.values(computeGenerations(st))) {
      rows = Math.max(rows, g);
    }
  }
  return { cols, rows };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * 枠に合わせて間隔を決める。sample を渡すと、見本の枠にも同じ大きさで入る間隔にする。
 *
 * rows は今の木の段数。枠より高く伸びたときだけ段を詰める。
 * 木の大きさと根元の位置は frame だけで決まるので、遊んでいる間は変わらない。
 */
export function fitMetrics(
  frame: Frame,
  board: Size,
  sample?: Size,
  rows: number = frame.rows,
): Metrics {
  const gaps = Math.max(1, frame.cols - 1);
  const narrow = board.width < 480;
  let padL = narrow ? 108 : 140;
  let padR = narrow ? 108 : 168;
  if ((board.width - padL - padR) / gaps < 76) {
    padL = 88;
    padR = 76;
  }
  const height = Math.min(board.height, sample?.height ?? board.height);
  // 高い盤面ほど大きくしてよい。お題が 1 行増えたくらいで木の大きさが変わらないよう、なだらかに上げる
  const maxScale =
    height < 340 ? 1.05 : 1.25 + 0.35 * clamp((height - 440) / 80, 0, 1);

  // 葉と鉢が大きいほど、節に残る広さは狭くなる。両方がちょうど釣り合う大きさを挟み込んで探す
  const spread = (scale: number): { colW: number; rowH: number; room: number } => {
    const room =
      height - (CROWN * scale + 34) - (ROOT_TO_SOIL + POT_DEPTH) * scale - FOOT;
    let colW = Math.min(152 * maxScale, (board.width - padL - padR) / gaps);
    if (sample) {
      const pad = POT_HALF_W * scale + 8;
      colW = Math.min(colW, (sample.width - pad * 2) / gaps);
    }
    return { colW, rowH: clamp(room / frame.rows, MIN_ROW_H, 68 * maxScale), room };
  };
  const fits = (scale: number): boolean => {
    const { colW, rowH } = spread(scale);
    return colW >= 120 * scale && rowH >= 56 * scale;
  };
  let scale = maxScale;
  if (!fits(scale)) {
    let small = MIN_SCALE;
    let large = maxScale;
    for (let i = 0; i < 16; i++) {
      const mid = (small + large) / 2;
      if (fits(mid)) small = mid;
      else large = mid;
    }
    scale = small;
  }
  const { colW, room } = spread(scale);
  let { rowH } = spread(scale);
  if (rows > frame.rows) rowH = Math.min(rowH, Math.max(MIN_ROW_H, room / rows));

  const contentW = padL + (frame.cols - 1) * colW + padR;
  const soilY = board.height - FOOT - POT_DEPTH * scale;
  return {
    width: board.width,
    height: board.height,
    colW,
    rowH,
    baseX: Math.round((board.width - contentW) / 2 + padL),
    rootY: Math.round(soilY - ROOT_TO_SOIL * scale),
    soilY,
    scale,
    textSize: narrow ? 12.5 : scale > 1.3 ? 15 : 14,
    textGap: Math.round(10 + 7.5 * scale),
  };
}

/** 文を出さない木（ホームの飾り・棚の鉢）。枠いっぱいに広げて中央に置く */
export function fitPlain(
  frame: Frame,
  size: Size,
  pad: { x: number; top: number },
  scale: number,
): Metrics {
  const gaps = Math.max(1, frame.cols - 1);
  const soilY = size.height - POT_DEPTH * scale;
  const rootY = soilY - ROOT_TO_SOIL * scale;
  const colW = (size.width - pad.x * 2) / gaps;
  return {
    ...size,
    colW,
    rowH: (rootY - pad.top) / frame.rows,
    baseX: (size.width - (frame.cols - 1) * colW) / 2,
    rootY,
    soilY,
    scale,
    textSize: 0,
    textGap: 0,
  };
}

/** 同じ間隔のまま、別の枠の中央に木を置き直す（見本用） */
export function centeredIn(m: Metrics, frame: Frame, size: Size): Metrics {
  const treeW = (frame.cols - 1) * m.colW;
  const drop = size.height - m.height;
  return {
    ...m,
    width: size.width,
    height: size.height,
    baseX: Math.round((size.width - treeW) / 2),
    rootY: m.rootY + drop,
    soilY: m.soilY + drop,
  };
}

/** 幹や枝がまっすぐな棒に見えないよう、段ごとに少しだけ左右へ振る。根元は動かさない */
function sway(col: number, gen: number, m: Metrics): number {
  if (gen === 0) return 0;
  return Math.round(Math.sin(gen * 1.9 + col * 2.3) * Math.min(12, m.colW * 0.075, m.rowH * 0.17));
}

export function placeCommits(
  state: BonsaiState,
  m: Metrics,
): Record<string, Pos> {
  const generations = computeGenerations(state);
  const col: Record<string, number> = {};
  state.branchOrder.forEach((id, i) => {
    col[id] = i;
  });
  const out: Record<string, Pos> = {};
  for (const c of Object.values(state.commits)) {
    const g = generations[c.id] ?? 0;
    const i = col[c.branch] ?? 0;
    out[c.id] = {
      x: m.baseX + i * m.colW + sway(i, g, m),
      y: m.rootY - g * m.rowH,
    };
  }
  return out;
}

// ---- 文 ----

/** 文字幅の見積もり。canvas で測らないのは、テストと描画で同じ結果にするため */
export function textWidth(text: string, size: number): number {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.3;
    else if (ch.charCodeAt(0) < 0x2000) w += 0.58;
    else w += 1;
  }
  return w * size;
}

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('ja', { granularity: 'word' })
    : null;

/** 折ってよい単位。「ログインフォーム追加」なら ログイン / フォーム / 追加 */
function wordsOf(text: string): string[] {
  if (!segmenter) return [...text];
  const words: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = words[words.length - 1];
    // 英数字と記号の続き（feat/cart など）は 1 語として扱う
    const ascii = /^[\x21-\x7e]+$/;
    if (last && ascii.test(last) && ascii.test(segment)) {
      words[words.length - 1] = last + segment;
    } else if (
      last &&
      (/^[ーっゃゅょッャュョ）」、。]/.test(segment) || /[（「]$/.test(last))
    ) {
      words[words.length - 1] = last + segment;
    } else {
      words.push(segment);
    }
  }
  return words;
}

/** コミットの文を maxLines 行までに折る。入りきらない分は … で省く */
export function wrapMessage(
  text: string,
  maxWidth: number,
  size: number,
  maxLines = 3,
): string[] {
  const lines: string[] = [];
  let line = '';
  const push = (): void => {
    if (line.trim()) lines.push(line.trim());
    line = '';
  };
  for (const word of wordsOf(text)) {
    if (textWidth((line + word).trim(), size) <= maxWidth) {
      line += word;
      continue;
    }
    push();
    if (textWidth(word, size) <= maxWidth) {
      line = word;
      continue;
    }
    for (const ch of word) {
      if (line && textWidth(line + ch, size) > maxWidth) {
        // 行の頭に来ると読みにくい字は、前の 1 字ごと次の行へ送る
        const carry = line.length > 1 && 'ーっゃゅょッャュョァィゥェォ'.includes(ch);
        const head = carry ? line.slice(-1) : '';
        if (carry) line = line.slice(0, -1);
        push();
        line = head;
      }
      line += ch;
    }
  }
  push();
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let tail = kept[maxLines - 1]!;
  while (tail.length > 1 && textWidth(`${tail}…`, size) > maxWidth) {
    tail = tail.slice(0, -1);
  }
  kept[maxLines - 1] = `${tail}…`;
  return kept;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Label {
  readonly side: 'left' | 'right';
  readonly lines: ReadonlyArray<string>;
  /** 番号も書くか。場所がなければ文だけにする */
  readonly hash: boolean;
  /** 節の高さからのずれ。混み合うときだけ上下に逃がす */
  readonly dy: number;
  readonly box: Rect;
}

const LINE_GAP = 2.5;
export const HASH_SIZE = 12;

export function lineHeight(m: Metrics): number {
  return m.textSize + LINE_GAP;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

export interface Obstacle extends Rect {
  /** 重なったときの重さ。葉や札は重く、線は軽い */
  readonly weight: number;
  /** このコミット自身の葉。文を置く側が side のときだけ比べる */
  readonly own?: string;
  readonly side?: 'left' | 'right';
  /** ほかのコミットから見た葉。本人とは比べない */
  readonly skip?: string;
}

/**
 * コミットの文を節の左右どちらに、何行で置くかを決める。
 * 置き方の候補を並べ、葉・札・枝・ほかの文との重なりがいちばん小さいものを取る。
 */
export function placeLabels(
  state: BonsaiState,
  m: Metrics,
  positions: Readonly<Record<string, Pos>>,
  obstacles: ReadonlyArray<Obstacle>,
): Record<string, Label> {
  const out: Record<string, Label> = {};
  const lineH = lineHeight(m);
  const last = state.branchOrder.length - 1;
  const commits = Object.values(state.commits).sort(
    (a, b) => (positions[b.id]?.y ?? 0) - (positions[a.id]?.y ?? 0),
  );
  // 1 周目は下から順に置き、2 周目以降は全部が置かれた状態で選び直す
  for (const c of [...commits, ...commits, ...commits]) {
    const p = positions[c.id];
    if (!p || !c.message) continue;
    const col = state.branchOrder.indexOf(c.branch);
    const prefer = col === 0 && last > 0 ? 'left' : 'right';
    const others = Object.entries(out).flatMap(([id, l]) => (id === c.id ? [] : [l.box]));
    let best: Label | null = null;
    let bestCost = Infinity;
    for (const side of ['left', 'right'] as const) {
      const room =
        side === 'left' ? p.x - m.textGap - 2 : m.width - p.x - m.textGap - 2;
      for (const share of [1, 0.75, 0.56, 0.42, 0.3]) {
        const max = Math.min(room, 176 * share);
        if (max < m.textSize * 2) continue;
        const lines = wrapMessage(c.message, max, m.textSize);
        for (const hash of [true, false]) {
          const w = Math.max(
            ...lines.map((l) => textWidth(l, m.textSize)),
            hash ? HASH_SIZE * 0.6 * 6 : 0,
          );
          const h = (lines.length + (hash ? 1 : 0)) * lineH;
          for (const dy of [0, -7, 7, -14, 14]) {
            const box: Rect = {
              x: side === 'left' ? p.x - m.textGap - w : p.x + m.textGap,
              y: p.y + dy - h / 2,
              w,
              h,
            };
            let cost =
              (side === prefer ? 0 : 60) +
              (lines.length - 1) * 14 +
              (hash ? 0 : 42) +
              Math.abs(dy) * 7 +
              (lines.some((l) => l.endsWith('…')) ? 400 : 0);
            for (const o of obstacles) {
              if (o.skip === c.id) continue;
              if (o.own === c.id ? o.side === side : o.own === undefined) {
                cost += overlap(box, o) * o.weight;
              }
            }
            for (const o of others) cost += overlap(box, o) * 6;
            if (box.x < 2 || box.x + box.w > m.width - 2) cost += 2000;
            if (cost < bestCost) {
              bestCost = cost;
              best = { side, lines, hash, dy, box };
            }
          }
        }
      }
    }
    if (best) out[c.id] = best;
  }
  return out;
}
