"use client";

import { useEffect, useRef } from "react";

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseSize: number;
  colorType: "ember" | "gold" | "ink" | "smoke";
  alpha: number;
  pulseSpeed: number;
  angle: number;
}

export default function InkCanvas3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);

    const fov = 400;
    const count = 90;
    const particles: Particle3D[] = [];

    // Mouse tracking for 3D physics interaction
    const mouse = { x: 0, y: 0, targetX: 0, targetY: 0, isMoving: false };
    let mouseTimeout: ReturnType<typeof setTimeout>;

    const initParticle = (p?: Partial<Particle3D>): Particle3D => {
      const types: Particle3D["colorType"][] = ["ember", "ember", "gold", "ink", "smoke"];
      return {
        x: (Math.random() - 0.5) * width * 1.5,
        y: (Math.random() - 0.5) * height * 1.5,
        z: p?.z ?? Math.random() * 800 + 50,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.2 - Math.random() * 0.5,
        vz: -0.8 - Math.random() * 1.2,
        baseSize: Math.random() * 4 + 2,
        colorType: types[Math.floor(Math.random() * types.length)],
        alpha: Math.random() * 0.7 + 0.3,
        pulseSpeed: Math.random() * 0.03 + 0.01,
        angle: Math.random() * Math.PI * 2,
        ...p,
      };
    };

    for (let i = 0; i < count; i++) {
      particles.push(initParticle());
    }

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.targetX = e.clientX - rect.left - width / 2;
      mouse.targetY = e.clientY - rect.top - height / 2;
      mouse.isMoving = true;
      clearTimeout(mouseTimeout);
      mouseTimeout = setTimeout(() => {
        mouse.isMoving = false;
      }, 1000);
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    let t = 0;
    const render = () => {
      t += 0.02;
      ctx.clearRect(0, 0, width, height);

      // Smooth mouse lerp
      mouse.x += (mouse.targetX - mouse.x) * 0.05;
      mouse.y += (mouse.targetY - mouse.y) * 0.05;

      const cx = width / 2;
      const cy = height / 2;

      // Determine current theme for adaptive particle palette
      const isLight = document.documentElement.getAttribute("data-theme") === "light";

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Move particle forward in 3D (z decreasing toward camera)
        p.z += p.vz;
        p.x += p.vx + Math.sin(t + p.angle) * 0.2;
        p.y += p.vy + Math.cos(t + p.angle) * 0.2;

        // Interactive 3D mouse turbulence
        if (mouse.isMoving) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 250 && dist > 1) {
            const force = (250 - dist) / 250 * 0.8;
            p.x += (dx / dist) * force * 3;
            p.y += (dy / dist) * force * 3;
          }
        }

        // Recycle particle if it passes camera or drifts too far
        if (p.z <= 10 || p.y < -height || Math.abs(p.x) > width) {
          particles[i] = initParticle({ z: 800, y: height / 2 + Math.random() * 100 });
          continue;
        }

        // 3D Perspective Projection
        const scale = fov / (fov + p.z);
        const sx = cx + p.x * scale;
        const sy = cy + p.y * scale;
        const radius = Math.max(1, p.baseSize * scale);

        // Alpha based on depth and pulse
        const depthAlpha = Math.min(1, Math.max(0, 1 - p.z / 800));
        const alpha = p.alpha * depthAlpha * (0.8 + Math.sin(t * 3 + p.angle) * 0.2);

        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);

        if (p.colorType === "ember") {
          // Crimson Vermilion Glow
          ctx.fillStyle = `rgba(224, 16, 47, ${alpha})`;
          ctx.shadowColor = isLight ? "rgba(200, 12, 38, 0.4)" : "rgba(224, 16, 47, 0.8)";
          ctx.shadowBlur = radius * 4;
        } else if (p.colorType === "gold") {
          // Saffron Gold
          ctx.fillStyle = `rgba(242, 210, 46, ${alpha * 0.9})`;
          ctx.shadowColor = "rgba(242, 210, 46, 0.6)";
          ctx.shadowBlur = radius * 3;
        } else if (p.colorType === "ink") {
          // Deep Sumi Ink Droplet
          ctx.fillStyle = isLight ? `rgba(22, 20, 18, ${alpha * 0.85})` : `rgba(239, 237, 230, ${alpha * 0.35})`;
          ctx.shadowBlur = 0;
        } else {
          // Smoke / Paper Dust
          ctx.fillStyle = isLight ? `rgba(90, 85, 75, ${alpha * 0.4})` : `rgba(255, 255, 255, ${alpha * 0.3})`;
          ctx.shadowBlur = radius * 2;
        }

        ctx.fill();
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      clearTimeout(mouseTimeout);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-canvas-3d" aria-hidden="true" />;
}
