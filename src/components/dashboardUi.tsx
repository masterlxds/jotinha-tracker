"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { MoodKey } from "../dashboard/dashboardShared.js";

export interface GamePaletteEntry {
  gradient: string;
  border: string;
  swatch: string;
  fallbackBg: string;
}

export const GAME_PALETTE: readonly GamePaletteEntry[] = [
  {
    gradient: "linear-gradient(180deg, #ff2a85 0%, #a855f7 100%)",
    border: "#ff2a85",
    swatch: "#ff2a85",
    fallbackBg: "#be185d",
  },
  {
    gradient: "linear-gradient(180deg, #22d3ee 0%, #2563eb 100%)",
    border: "#22d3ee",
    swatch: "#22d3ee",
    fallbackBg: "#1d4ed8",
  },
  {
    gradient: "linear-gradient(180deg, #facc15 0%, #f97316 100%)",
    border: "#facc15",
    swatch: "#f97316",
    fallbackBg: "#c2410c",
  },
  {
    gradient: "linear-gradient(180deg, #fde047 0%, #ec4899 100%)",
    border: "#fbbf24",
    swatch: "#fbbf24",
    fallbackBg: "#b45309",
  },
  {
    gradient: "linear-gradient(180deg, #34d399 0%, #06b6d4 100%)",
    border: "#34d399",
    swatch: "#10b981",
    fallbackBg: "#047857",
  },
  {
    gradient: "linear-gradient(180deg, #c084fc 0%, #6d28d9 100%)",
    border: "#c084fc",
    swatch: "#a855f7",
    fallbackBg: "#6d28d9",
  },
];

export const MOOD_EMOJI: Record<MoodKey, string> = {
  chill: "☀️",
  grind: "🌴",
  marathon: "🌙",
  plat: "🏆",
};

export const CHAIR_TIER_STYLES: Record<
  "cold" | "warm" | "hot" | "critical",
  { numColor: string; fillGrad: string; glow: string }
> = {
  cold: {
    numColor: "#22d3ee",
    fillGrad: "linear-gradient(90deg, #06b6d4 0%, #10b981 100%)",
    glow: "0 0 10px rgba(34, 211, 238, 0.5)",
  },
  warm: {
    numColor: "#facc15",
    fillGrad: "linear-gradient(90deg, #fbbf24 0%, #f59e0b 100%)",
    glow: "0 0 10px rgba(251, 191, 36, 0.55)",
  },
  hot: {
    numColor: "#fb923c",
    fillGrad: "linear-gradient(90deg, #f97316 0%, #ec4899 100%)",
    glow: "0 0 10px rgba(249, 115, 22, 0.65)",
  },
  critical: {
    numColor: "#ff2a85",
    fillGrad: "linear-gradient(90deg, #f97316 0%, #ff2a85 55%, #facc15 100%)",
    glow: "0 0 12px rgba(255, 42, 133, 0.75)",
  },
};

export function formatIntPt(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function getGameInitials(name: string): string {
  const cleaned = name
    .replace(/[®™:–—-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "PSN";
  if (cleaned.length === 1) return cleaned[0].slice(0, 3).toUpperCase();
  return cleaned
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

export function GameThumb({
  src,
  alt,
  className,
  fallbackBg = "#6d28d9",
  style,
}: {
  src?: string;
  alt: string;
  className: string;
  fallbackBg?: string;
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={`${className} icon-fallback`}
        style={{ background: fallbackBg, ...style }}
        aria-label={alt}
      >
        {getGameInitials(alt)}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      style={style}
      onError={() => setFailed(true)}
    />
  );
}
