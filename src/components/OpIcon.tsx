import type { ReactElement } from 'react';
import type { Mode } from '../lib/ops';

/** 操作の前後で枝がどう変わるかの小さな絵。下が古く、上が新しい（盤面と同じ向き） */
export function OpIcon({ mode }: { mode: Mode }): ReactElement {
  const line = { stroke: 'currentColor', strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const };
  const faint = { ...line, strokeDasharray: '1.5 3.6', opacity: 0.6 };
  const dot = (x: number, y: number, r = 2.9): ReactElement => (
    <circle cx={x} cy={y} r={r} fill="currentColor" />
  );
  const fresh = (x: number, y: number): ReactElement => (
    <circle cx={x} cy={y} r={3.6} className="op-new" />
  );
  return (
    <svg className="op-icon" viewBox="0 0 40 32" aria-hidden="true">
      {mode === 'merge' && (
        <>
          <path d="M12 28 V5" {...line} />
          <path d="M12 27 C 20 25, 28 24, 28 17 C 28 10, 20 9, 13 6" {...line} />
          {dot(12, 27)}
          {dot(28, 17)}
          {fresh(12, 5)}
        </>
      )}
      {mode === 'rebase' && (
        <>
          <path d="M12 28 V15" {...line} />
          <path d="M12 27 C 18 26, 23 26, 24 21" {...faint} />
          <path d="M12 15 C 20 14, 28 14, 28 5" {...line} />
          {dot(12, 27)}
          {dot(12, 15)}
          {fresh(28, 5)}
        </>
      )}
      {mode === 'cherry-pick' && (
        <>
          <path d="M10 28 V7" {...line} />
          <path d="M30 28 V16" {...line} opacity={0.45} />
          <path d="M25 13 C 22 7, 19 6, 16 6" {...faint} opacity={1} />
          {dot(10, 27)}
          {dot(30, 15)}
          {fresh(10, 6)}
        </>
      )}
      {mode === 'squash' && (
        <>
          <path d="M10 28 V7" {...line} />
          <path d="M30 28 V8" {...line} opacity={0.45} />
          {dot(30, 26, 2.3)}
          {dot(30, 17, 2.3)}
          {dot(30, 8, 2.3)}
          <path d="M25 17 C 21 14, 19 9, 16 7" {...faint} opacity={1} />
          {dot(10, 27)}
          {fresh(10, 6)}
        </>
      )}
      {mode === 'revert' && (
        <>
          <path d="M20 29 V6" {...line} />
          {dot(20, 27)}
          <circle cx={20} cy={17} r={3.4} className="op-hollow" />
          <path d="M17.8 14.8 l4.4 4.4 M22.2 14.8 l-4.4 4.4" stroke="currentColor" strokeWidth={1.4} />
          {fresh(20, 5)}
        </>
      )}
      {mode === 'reset' && (
        <>
          <path d="M16 28 V20" {...line} />
          <path d="M16 19 V5" {...faint} />
          {dot(16, 27)}
          <circle cx={16} cy={5} r={2.8} className="op-hollow" strokeDasharray="1.6 1.8" />
          <path d="M26 6 C 32 10, 32 17, 25 19 M28.6 15.2 L 24.6 19.2 L 29.4 21.4" {...line} />
          {fresh(16, 18)}
        </>
      )}
    </svg>
  );
}
