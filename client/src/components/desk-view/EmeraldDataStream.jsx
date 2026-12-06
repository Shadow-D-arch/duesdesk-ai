import { useEffect, useRef } from 'react';

const PARTICLE_COUNT = 120; // Strictly <= 300 particles

export function EmeraldDataStream({ runNonce, prefersReduced }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!runNonce || prefersReduced) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const width = canvas.offsetWidth || 600;
    const height = canvas.offsetHeight || 400;
    canvas.width = width;
    canvas.height = height;

    const particles = Array.from({ length: PARTICLE_COUNT }, (_, idx) => ({
      x: Math.random() * width * 0.25,
      y: height * (0.2 + ((idx * 17) % 60) / 100),
      vx: 2.8 + Math.random() * 2.4,
      vy: (Math.random() - 0.5) * 0.8,
      radius: 1.2 + Math.random() * 1.4,
      alpha: 0.4 + Math.random() * 0.55,
    }));

    let rafId = 0;
    let paused = typeof document !== 'undefined' && document.hidden;
    const startTime = performance.now();
    const duration = 1750;

    function handleVisibility() {
      paused = document.hidden;
      if (!paused && !rafId) {
        rafId = requestAnimationFrame(frame);
      }
    }

    document.addEventListener('visibilitychange', handleVisibility);

    function frame(now) {
      rafId = 0;
      if (paused) return;
      const elapsed = now - startTime;
      if (elapsed >= duration) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      const fade = 1 - Math.max(0, (elapsed - duration * 0.65) / (duration * 0.35));
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x > width) p.x = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(25, 230, 140, ${(p.alpha * fade).toFixed(2)})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [runNonce, prefersReduced]);

  if (!runNonce || prefersReduced) return null;

  return (
    <canvas
      ref={canvasRef}
      className="emerald-stream-canvas"
      aria-hidden="true"
    />
  );
}
