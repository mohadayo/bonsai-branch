import { stages } from '../stages';

const STORAGE_KEY = 'bonsai-branch-progress-v1';
interface StoredProgress {
  cleared: string[];
  stageIndex: number;
}

export function loadProgress(): StoredProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { cleared: [], stageIndex: 0 };
    const parsed = JSON.parse(raw) as StoredProgress;
    const validIds = new Set(stages.map((s) => s.id));
    const filteredCleared = Array.isArray(parsed.cleared)
      ? parsed.cleared.filter((id) => validIds.has(id))
      : [];
    let maxUnlocked = stages.length - 1;
    const clearedSet = new Set(filteredCleared);
    for (let i = 0; i < stages.length; i++) {
      if (!clearedSet.has(stages[i]!.id)) {
        maxUnlocked = i;
        break;
      }
    }
    const rawIndex = Number.isInteger(parsed.stageIndex)
      ? (parsed.stageIndex as number)
      : 0;
    return {
      cleared: filteredCleared,
      stageIndex: Math.max(0, Math.min(maxUnlocked, rawIndex)),
    };
  } catch {
    return { cleared: [], stageIndex: 0 };
  }
}

export function saveProgress(p: StoredProgress): void {
  try {
    // 複数タブで遊んでいても、別タブでクリアした分を上書きで消さないよう
    // cleared は保存済みの内容と合算する（stageIndex は後勝ちでよい）
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const prev = JSON.parse(raw) as StoredProgress;
        if (Array.isArray(prev.cleared)) {
          p = {
            ...p,
            cleared: Array.from(new Set([...prev.cleared, ...p.cleared])),
          };
        }
      }
    } catch {}
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {}
}
