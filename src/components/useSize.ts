import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Size } from '../lib/layout';

/** 要素の中身の実寸（px）。盤面はこの寸法をそのまま viewBox に使う */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, Size | null] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = (): void => {
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      if (width === 0 || height === 0) return;
      setSize((s) => (s?.width === width && s.height === height ? s : { width, height }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}
