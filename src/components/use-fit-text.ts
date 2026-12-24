"use client";

import { useLayoutEffect, useRef } from "react";
import { fitScale } from "@/lib/fit-scale";

/**
 * Shrinks slide copy until it fits the element around it, by setting the --fit
 * scale that the slide's font sizes multiply. `text` is the copy being measured.
 */
export function useFitText<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const copy = ref.current;
    const frame = copy?.parentElement;
    if (!copy || !frame) return;

    function fit() {
      if (!copy || !frame) return;
      const { paddingTop, paddingBottom } = getComputedStyle(copy);
      const available = frame.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
      const scale = fitScale((candidate) => {
        copy.style.setProperty("--fit", String(candidate));
        const top = copy.firstElementChild?.getBoundingClientRect().top ?? 0;
        const bottom = copy.lastElementChild?.getBoundingClientRect().bottom ?? 0;
        return bottom - top <= available;
      });
      copy.style.setProperty("--fit", String(scale));
    }

    // Observing reports once straight away, before paint, then on every resize.
    const observer = new ResizeObserver(fit);
    observer.observe(frame);
    // A late web font changes the wrapping without resizing the frame.
    document.fonts.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fit);
    };
  }, [text]);

  return ref;
}
