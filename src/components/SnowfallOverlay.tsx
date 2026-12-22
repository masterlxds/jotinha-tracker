"use client";

import { useEffect, useRef, useState } from "react";

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  driftPhase: number;
  alpha: number;
}

const DESKTOP_FLAKE_COUNT = 85;
const MOBILE_FLAKE_COUNT = 48;
const DESKTOP_BREAKPOINT = 640;

function createSnowflake(
  width: number,
  height: number,
  spawnAnywhere: boolean
): Snowflake {
  const isForeground = Math.random() < 0.25;
  return {
    x: Math.random() * width,
    y: spawnAnywhere ? Math.random() * height : -10 - Math.random() * 24,
    radius: isForeground ? 2.2 + Math.random() * 1.6 : 1 + Math.random() * 1.5,
    speedY: isForeground ? 0.85 + Math.random() * 0.75 : 0.4 + Math.random() * 0.55,
    driftAmp: 12 + Math.random() * 22,
    driftFreq: 0.00055 + Math.random() * 0.00065,
    driftPhase: Math.random() * Math.PI * 2,
    alpha: isForeground ? 0.55 + Math.random() * 0.3 : 0.25 + Math.random() * 0.35,
  };
}

export default function SnowfallOverlay({ enabled }: { enabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => {
      mediaQuery.removeEventListener("change", updatePreference);
    };
  }, []);

  useEffect(() => {
    if (!enabled || reducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Snowflake[] = [];
    let rafId = 0;
    let lastTime = performance.now();

    const targetCount = () =>
      width >= DESKTOP_BREAKPOINT ? DESKTOP_FLAKE_COUNT : MOBILE_FLAKE_COUNT;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desired = targetCount();
      if (flakes.length === 0) {
        flakes = Array.from({ length: desired }, () =>
          createSnowflake(width, height, true)
        );
      } else if (flakes.length < desired) {
        for (let i = flakes.length; i < desired; i++) {
          flakes.push(createSnowflake(width, height, true));
        }
      } else if (flakes.length > desired) {
        flakes.length = desired;
      }
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(now - lastTime, 50) / 16.6667;
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const flake = flakes[i];
        flake.y += flake.speedY * dt;

        const driftX =
          flake.x +
          Math.sin(now * flake.driftFreq + flake.driftPhase) * flake.driftAmp;

        if (flake.y - flake.radius > height) {
          flakes[i] = createSnowflake(width, height, false);
          continue;
        }

        ctx.beginPath();
        ctx.arc(driftX, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 250, 252, ${flake.alpha.toFixed(3)})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    resize();
    window.addEventListener("resize", resize);
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [enabled, reducedMotion]);

  if (!enabled || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 40,
      }}
    />
  );
}
