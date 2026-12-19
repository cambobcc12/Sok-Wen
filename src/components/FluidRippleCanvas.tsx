import React, { useEffect, useRef } from 'react';

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  hue: number;
  sat: number;
  light: number;
}

interface RippleRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  hue: number;
}

interface FluidRippleCanvasProps {
  className?: string;
}

/**
 * Interactive Fluid / Smoke & Ocean-Ripple Cursor Effect canvas.
 * Reacts smoothly to both mouse movement on desktop and touch dragging/tapping on mobile.
 */
export const FluidRippleCanvas: React.FC<FluidRippleCanvasProps> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: SmokeParticle[] = [];
    const ripples: RippleRing[] = [];
    const hues = [196, 208, 330, 340, 275]; // Ocean cyan, sky blue, sakura pink, soft rose, lavender

    let lastX = width * 0.5;
    let lastY = height * 0.5;
    let hasMoved = false;
    let time = 0;

    const spawnBurst = (x: number, y: number, vx: number, vy: number, count: number) => {
      for (let i = 0; i < count; i += 1) {
        if (particles.length > 58) particles.shift();
        const hue = hues[Math.floor(Math.random() * hues.length)];
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 0.8 + 0.25;
        particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 14,
          vx: vx * 0.22 + Math.cos(angle) * speed,
          vy: vy * 0.22 + Math.sin(angle) * speed - 0.25,
          radius: 16 + Math.random() * 24,
          maxRadius: 95 + Math.random() * 90,
          life: 0,
          maxLife: 70 + Math.random() * 55,
          hue,
          sat: hue > 250 ? 85 : 88,
          light: hue > 250 ? 78 : 74,
        });
      }
    };

    const spawnRipple = (x: number, y: number, big = false) => {
      if (ripples.length > 18) ripples.shift();
      ripples.push({
        x,
        y,
        radius: 10,
        maxRadius: big ? 230 : 145,
        alpha: big ? 0.55 : 0.36,
        hue: hues[Math.floor(Math.random() * 3)], // bias ocean cyan & sakura pink
      });
    };

    let lastRippleAt = 0;
    const handlePointerMove = (clientX: number, clientY: number) => {
      if (prefersReducedMotion) return;
      const dx = hasMoved ? clientX - lastX : 0;
      const dy = hasMoved ? clientY - lastY : 0;
      lastX = clientX;
      lastY = clientY;
      hasMoved = true;

      const speed = Math.hypot(dx, dy);
      spawnBurst(clientX, clientY, Math.max(-18, Math.min(18, dx)), Math.max(-18, Math.min(18, dy)), speed > 14 ? 4 : 2);

      const now = performance.now();
      if (now - lastRippleAt > 110 && speed > 4) {
        spawnRipple(clientX, clientY, false);
        lastRippleAt = now;
      }
    };

    const onMouseMove = (e: MouseEvent) => handlePointerMove(e.clientX, e.clientY);
    const onPointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      lastX = e.clientX;
      lastY = e.clientY;
      hasMoved = true;
      spawnBurst(e.clientX, e.clientY, 0, -1, 8);
      spawnRipple(e.clientX, e.clientY, true);
    };
    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) handlePointerMove(touch.clientX, touch.clientY);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    const render = () => {
      time += 0.014;
      ctx.clearRect(0, 0, width, height);

      // Ambient drifting pastel ocean & sakura currents (visible even before touch/mouse!)
      const blobs = [
        {
          x: width * (0.22 + Math.sin(time * 0.7) * 0.08),
          y: height * (0.28 + Math.cos(time * 0.5) * 0.07),
          r: Math.max(width, height) * 0.34,
          color: 'rgba(125, 211, 252, 0.36)', // ocean sky
        },
        {
          x: width * (0.78 + Math.cos(time * 0.6) * 0.09),
          y: height * (0.34 + Math.sin(time * 0.8) * 0.08),
          r: Math.max(width, height) * 0.36,
          color: 'rgba(249, 168, 212, 0.42)', // sakura pink
        },
        {
          x: width * (0.5 + Math.sin(time * 0.45 + 1.2) * 0.12),
          y: height * (0.76 + Math.cos(time * 0.55) * 0.06),
          r: Math.max(width, height) * 0.34,
          color: 'rgba(167, 243, 208, 0.28)', // seafoam mist
        },
      ];

      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, b.color);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw soft liquid smoke trail particles
      ctx.globalCompositeOperation = 'source-over';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const progress = p.life / p.maxLife;
        // Gentle ocean swirl drift
        p.vx += Math.sin(p.y * 0.01 + time * 1.4) * 0.035;
        p.vy += Math.cos(p.x * 0.01 + time * 1.1) * 0.025;
        p.vx *= 0.965;
        p.vy *= 0.965;
        p.x += p.vx;
        p.y += p.vy;
        const r = p.radius + (p.maxRadius - p.radius) * Math.pow(progress, 0.72);
        const alpha = (1 - progress) * (1 - progress) * 0.42;

        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        grad.addColorStop(0, `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${alpha})`);
        grad.addColorStop(0.55, `hsla(${p.hue}, ${p.sat}%, ${p.light + 10}%, ${alpha * 0.45})`);
        grad.addColorStop(1, `hsla(${p.hue}, 100%, 96%, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw translucent ocean-water ripple rings
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const rp = ripples[i];
        rp.radius += 2.6;
        rp.alpha *= 0.962;
        if (rp.radius >= rp.maxRadius || rp.alpha < 0.015) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `hsla(${rp.hue}, 86%, 72%, ${rp.alpha})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${rp.alpha * 0.7})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, Math.max(2, rp.radius - 7), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Subtle animated ocean wave silk bands along bottom edge
      const waveYBase = height * 0.87;
      for (let w = 0; w < 2; w += 1) {
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 28) {
          const y =
            waveYBase +
            w * 28 +
            Math.sin(x * 0.008 + time * (1.1 + w * 0.45) + w * 2) * 16 +
            Math.cos(x * 0.004 - time * 0.7) * 10;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle =
          w === 0 ? 'rgba(186, 230, 253, 0.34)' : 'rgba(252, 231, 243, 0.42)';
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full ${className}`}
    />
  );
};
