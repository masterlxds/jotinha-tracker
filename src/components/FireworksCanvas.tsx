"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

type BurstKind = "peony" | "ring" | "willow";

interface Rocket {
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  color: string;
  kind: BurstKind;
  trail: Array<{ x: number; y: number }>;
  age: number;
  maxAge: number;
}

interface Particle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  size: number;
  twinkle: boolean;
  twinklePhase: number;
}

interface SkyFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
}

interface PendingLaunch {
  delayMs: number;
  targetX?: number;
  targetY?: number;
  kind?: BurstKind;
  color?: string;
}

const FIREWORK_COLORS = [
  "#facc15",
  "#fef08a",
  "#ff2a85",
  "#22d3ee",
  "#c084fc",
  "#fb923c",
  "#ffffff",
] as const;

const WILLOW_COLORS = ["#fef08a", "#facc15", "#fde68a", "#fbbf24"] as const;

const MAX_PARTICLES_STAGE = 520;
const MAX_PARTICLES_AMBIENT = 260;

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function pickBurstKind(): BurstKind {
  const r = Math.random();
  if (r < 0.45) return "peony";
  if (r < 0.72) return "ring";
  return "willow";
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawStaticSparkles(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
  const bursts = [
    { x: width * 0.24, y: height * 0.24, r: Math.min(width, height) * 0.14, color: "#facc15" },
    { x: width * 0.47, y: height * 0.18, r: Math.min(width, height) * 0.11, color: "#22d3ee" },
    { x: width * 0.78, y: height * 0.16, r: Math.min(width, height) * 0.09, color: "#ff2a85" },
  ];

  for (const burst of bursts) {
    const glow = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, burst.r * 1.4);
    glow.addColorStop(0, hexToRgba(burst.color, 0.35));
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(burst.x, burst.y, burst.r * 1.4, 0, Math.PI * 2);
    ctx.fill();

    const rays = 24;
    for (let i = 0; i < rays; i++) {
      const angle = (Math.PI * 2 * i) / rays;
      const inner = burst.r * 0.22;
      const outer = burst.r * (0.78 + (i % 3) * 0.14);
      ctx.beginPath();
      ctx.moveTo(burst.x + Math.cos(angle) * inner, burst.y + Math.sin(angle) * inner);
      ctx.lineTo(burst.x + Math.cos(angle) * outer, burst.y + Math.sin(angle) * outer);
      ctx.strokeStyle = hexToRgba(i % 2 === 0 ? burst.color : "#ffffff", 0.78);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

export default function FireworksCanvas({
  mode,
  enabled,
  salvoToken = 0,
  interactive = false,
  className,
}: {
  mode: "stage" | "ambient";
  enabled: boolean;
  salvoToken?: number;
  interactive?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const triggerSalvoRef = useRef<(() => void) | null>(null);
  const launchAtRef = useRef<((x: number, y: number) => void) | null>(null);
  const lastSalvoTokenRef = useRef<number>(salvoToken);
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
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;

    const resize = () => {
      const rect =
        mode === "ambient"
          ? { width: window.innerWidth, height: window.innerHeight }
          : canvas.getBoundingClientRect();
      width = Math.max(0, Math.floor(rect.width));
      height = Math.max(0, Math.floor(rect.height));
      if (width <= 0 || height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (reducedMotion && mode === "stage") {
        drawStaticSparkles(ctx, width, height);
      }
    };

    const resizeObserver =
      mode === "stage" && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => resize())
        : null;

    if (resizeObserver) {
      resizeObserver.observe(canvas);
    }
    window.addEventListener("resize", resize);
    resize();

    if (reducedMotion) {
      triggerSalvoRef.current = null;
      launchAtRef.current = null;
      return () => {
        if (resizeObserver) resizeObserver.disconnect();
        window.removeEventListener("resize", resize);
      };
    }

    const rockets: Rocket[] = [];
    const particles: Particle[] = [];
    const flashes: SkyFlash[] = [];
    const pending: PendingLaunch[] = [];

    const maxParticles = mode === "stage" ? MAX_PARTICLES_STAGE : MAX_PARTICLES_AMBIENT;
    let rafId = 0;
    let lastTime = performance.now();
    let autoLaunchTimerMs = mode === "stage" ? 450 : 1200;

    const pickTarget = (): { x: number; y: number } => {
      if (mode === "stage") {
        // Prioriza o céu aberto à esquerda/topo para emoldurar a mascote sem cobrir o rosto.
        const r = Math.random();
        if (r < 0.72) {
          return {
            x: width * (0.1 + Math.random() * 0.48),
            y: height * (0.12 + Math.random() * 0.34),
          };
        }
        return {
          x: width * (0.58 + Math.random() * 0.32),
          y: height * (0.09 + Math.random() * 0.16),
        };
      }

      // No modo ambiente, distribui pelo topo e pelas laterais com discrição.
      const r = Math.random();
      if (r < 0.42) {
        return {
          x: width * (0.04 + Math.random() * 0.18),
          y: height * (0.1 + Math.random() * 0.38),
        };
      }
      if (r < 0.84) {
        return {
          x: width * (0.78 + Math.random() * 0.18),
          y: height * (0.1 + Math.random() * 0.38),
        };
      }
      return {
        x: width * (0.25 + Math.random() * 0.5),
        y: height * (0.06 + Math.random() * 0.16),
      };
    };

    const spawnRocket = (options?: {
      targetX?: number;
      targetY?: number;
      kind?: BurstKind;
      color?: string;
    }) => {
      if (width <= 0 || height <= 0) return;
      const target =
        typeof options?.targetX === "number" && typeof options?.targetY === "number"
          ? { x: options.targetX, y: options.targetY }
          : pickTarget();
      const kind = options?.kind ?? pickBurstKind();
      const color =
        options?.color ?? (kind === "willow" ? pickRandom(WILLOW_COLORS) : pickRandom(FIREWORK_COLORS));
      const startX =
        mode === "stage"
          ? Math.max(width * 0.06, Math.min(width * 0.94, target.x + (Math.random() - 0.5) * 90))
          : Math.max(20, Math.min(width - 20, target.x + (Math.random() - 0.5) * 100));
      const startY = mode === "stage" ? height * 0.82 : height + 12;
      const maxAge = mode === "stage" ? 0.42 + Math.random() * 0.18 : 0.72 + Math.random() * 0.25;

      rockets.push({
        x: startX,
        y: startY,
        startX,
        startY,
        targetX: target.x,
        targetY: target.y,
        vx: (target.x - startX) / maxAge,
        vy: (target.y - startY) / maxAge,
        color,
        kind,
        trail: [],
        age: 0,
        maxAge,
      });
    };

    const explodeRocket = (rocket: Rocket) => {
      if (particles.length >= maxParticles) {
        particles.splice(0, Math.min(60, particles.length));
      }

      const scaleBase = mode === "stage" ? Math.min(width, height) / 420 : Math.min(width, height) / 760;
      const power = Math.max(0.65, Math.min(1.4, scaleBase));
      const secondaryColor =
        rocket.kind === "willow" ? "#ffffff" : pickRandom(FIREWORK_COLORS);

      flashes.push({
        x: rocket.x,
        y: rocket.y,
        radius: (mode === "stage" ? 95 : 110) * power,
        color: rocket.color,
        alpha: mode === "stage" ? 0.42 : 0.2,
      });

      const count =
        rocket.kind === "ring"
          ? mode === "stage"
            ? 36
            : 24
          : rocket.kind === "willow"
            ? mode === "stage"
              ? 46
              : 28
            : mode === "stage"
              ? 52
              : 32;

      for (let i = 0; i < count; i++) {
        const baseAngle = (Math.PI * 2 * i) / count;
        const angle =
          rocket.kind === "ring"
            ? baseAngle + (Math.random() - 0.5) * 0.04
            : baseAngle + (Math.random() - 0.5) * 0.2;

        let speed: number;
        if (rocket.kind === "ring") {
          speed = (118 + Math.random() * 14) * power;
        } else if (rocket.kind === "willow") {
          speed = (52 + Math.random() * 92) * power;
        } else {
          speed = (65 + Math.random() * 125) * power;
        }

        const pColor =
          rocket.kind === "ring"
            ? i % 2 === 0
              ? rocket.color
              : secondaryColor
            : i % 5 === 0
              ? "#ffffff"
              : rocket.color;

        particles.push({
          x: rocket.x,
          y: rocket.y,
          prevX: rocket.x,
          prevY: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: pColor,
          alpha: mode === "stage" ? 0.96 : 0.72,
          decay:
            rocket.kind === "willow"
              ? 0.42 + Math.random() * 0.26
              : 0.68 + Math.random() * 0.42,
          gravity: rocket.kind === "willow" ? 132 : 92,
          drag: rocket.kind === "willow" ? 0.972 : 0.958,
          size:
            rocket.kind === "willow"
              ? 1.7 + Math.random() * 1.1
              : 1.5 + Math.random() * 1.6,
          twinkle: rocket.kind === "willow" || Math.random() < 0.32,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }

      // Centro brilhante dourado/branco
      const sparkCount = mode === "stage" ? 10 : 6;
      for (let i = 0; i < sparkCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (18 + Math.random() * 34) * power;
        particles.push({
          x: rocket.x,
          y: rocket.y,
          prevX: rocket.x,
          prevY: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: "#ffffff",
          alpha: 0.9,
          decay: 1.5,
          gravity: 35,
          drag: 0.94,
          size: 1.2 + Math.random() * 0.9,
          twinkle: true,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }
    };

    const enqueueSalvo = () => {
      if (width <= 0 || height <= 0) {
        pending.push(
          { delayMs: 120 },
          { delayMs: 280 },
          { delayMs: 460 },
          { delayMs: 650 }
        );
        return;
      }
      const shots: PendingLaunch[] =
        mode === "stage"
          ? [
              { delayMs: 0, targetX: width * 0.2, targetY: height * 0.26, color: "#facc15", kind: "willow" },
              { delayMs: 140, targetX: width * 0.44, targetY: height * 0.19, color: "#ff2a85", kind: "peony" },
              { delayMs: 290, targetX: width * 0.31, targetY: height * 0.36, color: "#22d3ee", kind: "ring" },
              { delayMs: 440, targetX: width * 0.79, targetY: height * 0.16, color: "#c084fc", kind: "peony" },
              { delayMs: 610, targetX: width * 0.52, targetY: height * 0.29, color: "#fef08a", kind: "willow" },
            ]
          : [
              { delayMs: 0 },
              { delayMs: 260 },
              { delayMs: 520 },
            ];
      pending.push(...shots);
    };

    triggerSalvoRef.current = enqueueSalvo;
    launchAtRef.current = (x: number, y: number) => {
      spawnRocket({ targetX: x, targetY: y });
    };

    if (mode === "stage") {
      enqueueSalvo();
    }

    const drawFrame = (now: number) => {
      const dtMs = Math.min(now - lastTime, 50);
      const dtSec = dtMs / 1000;
      const dtFrame = dtMs / 16.6667;
      lastTime = now;

      if (width > 0 && height > 0) {
        // Limpa preservando transparência (no modo stage, mix-blend-mode: screen funde com a arte)
        ctx.clearRect(0, 0, width, height);

        // Processa lançamentos agendados
        for (let i = pending.length - 1; i >= 0; i--) {
          pending[i].delayMs -= dtMs;
          if (pending[i].delayMs <= 0) {
            const shot = pending[i];
            pending.splice(i, 1);
            spawnRocket(shot);
          }
        }

        autoLaunchTimerMs -= dtMs;
        if (autoLaunchTimerMs <= 0) {
          spawnRocket();
          if (mode === "stage" && Math.random() < 0.45) {
            pending.push({ delayMs: 180 + Math.random() * 240 });
          }
          autoLaunchTimerMs =
            mode === "stage" ? 950 + Math.random() * 850 : 2100 + Math.random() * 1900;
        }

        // Flashes radiais de explosão
        for (let i = flashes.length - 1; i >= 0; i--) {
          const flash = flashes[i];
          flash.alpha -= dtSec * 1.45;
          if (flash.alpha <= 0.005) {
            flashes.splice(i, 1);
            continue;
          }
          const grad = ctx.createRadialGradient(
            flash.x,
            flash.y,
            0,
            flash.x,
            flash.y,
            flash.radius
          );
          grad.addColorStop(0, hexToRgba("#ffffff", flash.alpha * 0.55));
          grad.addColorStop(0.35, hexToRgba(flash.color, flash.alpha * 0.45));
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Foguetes subindo
        for (let i = rockets.length - 1; i >= 0; i--) {
          const rocket = rockets[i];
          rocket.age += dtSec;
          const progress = Math.min(1, rocket.age / rocket.maxAge);
          const eased = 1 - Math.pow(1 - progress, 2);

          rocket.trail.push({ x: rocket.x, y: rocket.y });
          if (rocket.trail.length > 8) {
            rocket.trail.shift();
          }

          rocket.x = rocket.startX + (rocket.targetX - rocket.startX) * progress;
          rocket.y = rocket.startY + (rocket.targetY - rocket.startY) * eased;

          for (let t = 1; t < rocket.trail.length; t++) {
            const prev = rocket.trail[t - 1];
            const curr = rocket.trail[t];
            const ratio = t / rocket.trail.length;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(curr.x, curr.y);
            ctx.strokeStyle = hexToRgba(rocket.color, ratio * (mode === "stage" ? 0.85 : 0.55));
            ctx.lineWidth = ratio * 2.2;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(rocket.x, rocket.y, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();

          if (progress >= 1) {
            explodeRocket(rocket);
            rockets.splice(i, 1);
          }
        }

        // Partículas das explosões
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.prevX = p.x;
          p.prevY = p.y;
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          const dragPow = Math.pow(p.drag, dtFrame);
          p.vx *= dragPow;
          p.vy = p.vy * dragPow + p.gravity * dtSec;
          p.alpha -= p.decay * dtSec;

          if (p.alpha <= 0.02) {
            particles.splice(i, 1);
            continue;
          }

          const twinkleFactor = p.twinkle
            ? 0.55 + 0.45 * Math.sin(now * 0.022 + p.twinklePhase)
            : 1;
          const alpha = p.alpha * twinkleFactor;

          ctx.beginPath();
          ctx.moveTo(p.prevX, p.prevY);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = hexToRgba(p.color, alpha * 0.88);
          ctx.lineWidth = p.size;
          ctx.lineCap = "round";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba("#ffffff", alpha * 0.7);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
      triggerSalvoRef.current = null;
      launchAtRef.current = null;
    };
  }, [enabled, mode, reducedMotion]);

  useEffect(() => {
    if (salvoToken !== lastSalvoTokenRef.current) {
      lastSalvoTokenRef.current = salvoToken;
      if (enabled && triggerSalvoRef.current) {
        triggerSalvoRef.current();
      }
    }
  }, [enabled, salvoToken]);

  if (!enabled || (reducedMotion && mode === "ambient")) {
    return null;
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !launchAtRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    launchAtRef.current(x, y);
  };

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
      onPointerDown={interactive ? handlePointerDown : undefined}
      style={
        mode === "ambient"
          ? {
              position: "fixed",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
              zIndex: 40,
            }
          : {
              pointerEvents: interactive ? "auto" : "none",
            }
      }
    />
  );
}
