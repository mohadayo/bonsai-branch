import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { HowTo } from './components/HowTo';
import { Home } from './components/Home';
import { Play, type Draft } from './components/Play';
import { loadProgress, saveProgress } from './lib/storage';
import { stages } from './stages';

export default function App(): ReactElement {
  const initial = useMemo(() => loadProgress(), []);
  const [stageIndex, setStageIndex] = useState(initial.stageIndex);
  const [cleared, setCleared] = useState<ReadonlySet<string>>(
    () => new Set(initial.cleared),
  );
  const [view, setView] = useState<'home' | 'play'>('home');
  // 同じ問題を最初からやり直すときに、盤面を作り直すための番号
  const [round, setRound] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [howTo, setHowTo] = useState(false);

  const stage = stages[stageIndex]!;
  const maxUnlocked = useMemo(() => {
    const i = stages.findIndex((s) => !cleared.has(s.id));
    return i === -1 ? stages.length - 1 : i;
  }, [cleared]);

  useEffect(() => {
    saveProgress({ cleared: Array.from(cleared), stageIndex });
  }, [stageIndex, cleared]);

  function openStage(index: number): void {
    if (index < 0 || index > maxUnlocked) return;
    setStageIndex(index);
    setRound((r) => r + 1);
    setView('play');
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    if (view !== 'play') return;
    const onKey = (e: KeyboardEvent): void => {
      // Cmd+←→ はブラウザの「戻る / 進む」なので奪わない。Shift で移動する
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stageIndex < maxUnlocked) openStage(stageIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stageIndex > 0) openStage(stageIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className={`app app-${view}`}>
      <header className="header">
        <h1>
          <button
            type="button"
            className="logo"
            onClick={() => setView('home')}
            aria-label="盆栽ブランチ。ホームへ"
            disabled={view === 'home'}
          >
            <svg
              className="logo-art"
              viewBox="0 0 200 28"
              aria-hidden="true"
              preserveAspectRatio="xMidYMax meet"
            >
              <path
                d="M 18 26 Q 42 8 78 14 Q 116 20 154 6"
                stroke="#7d5740"
                strokeWidth={1.1}
                fill="none"
                strokeLinecap="round"
                opacity={0.85}
              />
              <path
                d="M 78 14 Q 84 6 92 3"
                stroke="#7d5740"
                strokeWidth={0.8}
                fill="none"
                strokeLinecap="round"
                opacity={0.7}
              />
              <path
                d="M 120 17 Q 126 11 134 9"
                stroke="#7d5740"
                strokeWidth={0.8}
                fill="none"
                strokeLinecap="round"
                opacity={0.7}
              />
              <circle cx="42" cy="14" r="2.6" fill="#6d8763" />
              <circle cx="78" cy="14" r="2.2" fill="#ab8b4b" />
              <circle cx="92" cy="3" r="1.9" fill="#6d8763" />
              <circle cx="120" cy="17" r="2.2" fill="#9c4b58" />
              <circle cx="134" cy="9" r="1.9" fill="#ab8b4b" />
              <circle cx="154" cy="6" r="2.4" fill="#6d8763" />
            </svg>
            <span className="logo-text">盆栽ブランチ</span>
          </button>
        </h1>
        <nav className="nav" aria-label="問題の移動">
          {view === 'play' && (
            <>
              <button
                type="button"
                className="nav-btn"
                onClick={() => openStage(stageIndex - 1)}
                disabled={stageIndex === 0}
                aria-label="前の問"
                title="前の問（Shift + ←）"
              >
                ←
              </button>
              <span className="nav-num">
                {stageIndex + 1}
                <span className="nav-total"> / {stages.length}</span>
              </span>
              <button
                type="button"
                className="nav-btn"
                onClick={() => openStage(stageIndex + 1)}
                disabled={stageIndex >= maxUnlocked}
                aria-label="次の問"
                title="次の問（Shift + →）"
              >
                →
              </button>
            </>
          )}
          <button
            type="button"
            className="nav-btn"
            onClick={() => setHowTo(true)}
            aria-label="あそびかた"
            title="あそびかた"
          >
            ?
          </button>
        </nav>
      </header>

      {view === 'home' ? (
        <Home
          cleared={cleared}
          maxUnlocked={maxUnlocked}
          onOpen={openStage}
        />
      ) : (
        <Play
          key={`${stage.id}-${round}`}
          stage={stage}
          number={stageIndex + 1}
          isLast={stageIndex === stages.length - 1}
          alreadyCleared={cleared.has(stage.id)}
          draft={draft?.stageId === stage.id ? draft : null}
          onDraft={setDraft}
          onCleared={() => setCleared((prev) => new Set(prev).add(stage.id))}
          onNext={() => openStage(stageIndex + 1)}
          onHome={() => setView('home')}
        />
      )}

      <HowTo open={howTo} onClose={() => setHowTo(false)} />
    </div>
  );
}
