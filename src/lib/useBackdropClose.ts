import { useEffect, useRef, type RefObject } from 'react';

/**
 * Menutup <dialog> bila pengguna menekan dan melepas klik di latar belakang (bukan di dalam dialog).
 * Dipasang lewat addEventListener karena ini kemudahan untuk mouse; pengguna keyboard memakai Esc.
 */
export function useBackdropClose(ref: RefObject<HTMLDialogElement | null>, onClose: () => void): void {
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    let downOnBackdrop = false;
    const down = (e: MouseEvent) => {
      downOnBackdrop = e.target === d;
    };
    const click = (e: MouseEvent) => {
      if (downOnBackdrop && e.target === d) cb.current();
      downOnBackdrop = false;
    };
    d.addEventListener('mousedown', down);
    d.addEventListener('click', click);
    return () => {
      d.removeEventListener('mousedown', down);
      d.removeEventListener('click', click);
    };
  }, [ref]);
}
