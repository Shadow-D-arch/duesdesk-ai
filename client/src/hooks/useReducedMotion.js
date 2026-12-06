import { useEffect, useState } from 'react';

export function useReducedMotionAndViewport() {
  const [prefersReduced, setPrefersReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;

    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const widthMq = window.matchMedia('(max-width: 768px)');

    const onMotionChange = (e) => setPrefersReduced(e.matches);
    const onWidthChange = (e) => setIsMobile(e.matches);

    motionMq.addEventListener('change', onMotionChange);
    widthMq.addEventListener('change', onWidthChange);
    return () => {
      motionMq.removeEventListener('change', onMotionChange);
      widthMq.removeEventListener('change', onWidthChange);
    };
  }, []);

  return {
    prefersReduced,
    isMobile,
    shouldDefaultToList: prefersReduced || isMobile,
  };
}
