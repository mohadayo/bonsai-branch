import {
  cherryPickBranch,
  mergeBranches,
  rebaseBranch,
  resetBranch,
  revertBranch,
  squashMergeBranches,
} from './dag';
import type { BonsaiState, MergeResult } from '../types';

export type Mode =
  | 'merge'
  | 'rebase'
  | 'cherry-pick'
  | 'squash'
  | 'revert'
  | 'reset';

export function applyOp(
  state: BonsaiState,
  mode: Mode,
  source: string,
  target: string,
): MergeResult {
  switch (mode) {
    case 'merge':
      return mergeBranches(state, source, target);
    case 'rebase':
      return rebaseBranch(state, source, target);
    case 'cherry-pick':
      return cherryPickBranch(state, source, target);
    case 'squash':
      return squashMergeBranches(state, source, target);
    case 'revert':
      return revertBranch(state, source, target);
    case 'reset':
      return resetBranch(state, source, target);
  }
}

export interface OpInfo {
  readonly mode: Mode;
  /** ボタンに添える短い説明 */
  readonly gloss: string;
  /** 動かす枝と相手が決まったときの一文 */
  readonly sentence: (source: string, target: string) => string;
}

export const OP_GROUPS: ReadonlyArray<{
  readonly label: string;
  readonly ops: ReadonlyArray<OpInfo>;
}> = [
  {
    label: '取り込む',
    ops: [
      {
        mode: 'merge',
        gloss: '合流させる',
        sentence: (s, t) => `${s} を ${t} に合流させる`,
      },
      {
        mode: 'rebase',
        gloss: '根元を移す',
        sentence: (s, t) => `${s} の根元を ${t} の先端に移す`,
      },
      {
        mode: 'cherry-pick',
        gloss: '1 つだけ写す',
        sentence: (s, t) => `${s} の先端の 1 つだけを ${t} に写す`,
      },
      {
        mode: 'squash',
        gloss: 'まとめて入れる',
        sentence: (s, t) => `${s} を 1 つにまとめて ${t} に入れる`,
      },
    ],
  },
  {
    label: '巻き戻す',
    ops: [
      {
        mode: 'revert',
        gloss: '打ち消しを足す',
        sentence: (s, t) => `${s} の先端を打ち消す記録を ${t} に足す`,
      },
      {
        mode: 'reset',
        gloss: '先端を戻す',
        sentence: (s, t) => `${s} の先端を ${t} の位置まで戻す`,
      },
    ],
  },
];

export const OPS: ReadonlyArray<OpInfo> = OP_GROUPS.flatMap((g) => g.ops);

export function opInfo(mode: Mode): OpInfo {
  return OPS.find((o) => o.mode === mode)!;
}
