import { useEffect, useRef, type ReactElement } from 'react';

const KEYS: ReadonlyArray<readonly [string, string]> = [
  ['1 〜 6', '操作を選ぶ'],
  ['Z', '一手戻す'],
  ['R', '最初から'],
  ['Shift + ← →', '前・次の問'],
  ['Esc', '選ぶのをやめる'],
];

export function HowTo({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}): ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="howto"
      aria-labelledby="howto-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="howto-body">
        <h2 id="howto-title">あそびかた</h2>
        <ol>
          <li>お題を読んで、合いそうな操作を選ぶ</li>
          <li>
            動かす枝の先をつかんで、相手の枝の先に重ねる。つかまずに、押して選ぶ →
            相手を押す、でも同じ
          </li>
          <li>お題どおりの形に整えばクリア。見本は「見本を見る」でいつでも見られる</li>
        </ol>
        <dl className="howto-keys">
          {KEYS.map(([key, what]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn primary" onClick={onClose}>
          閉じる
        </button>
      </div>
    </dialog>
  );
}
