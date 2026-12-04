"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Laptop, Moon, Sun } from "lucide-react";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ---------------------------------------------------------------------------
// Custom Vector Brand Logo — Minimalist Geometric Prism "K"
// ---------------------------------------------------------------------------

interface KhoihubLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

export function KhoihubLogo({
  size = 38,
  showWordmark = true,
  subtitle,
  className,
}: KhoihubLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-3 select-none", className)}>
      <div
        className="relative flex items-center justify-center rounded-[28%] liquid-logo-emblem shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          width={size * 0.62}
          height={size * 0.62}
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="khoihub-k-stem" x1="4" y1="3" x2="18" y2="33" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="50%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
            <linearGradient id="khoihub-k-wing" x1="14" y1="5" x2="32" y2="31" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="48%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          {/* Left vertical crystalline pillar */}
          <rect x="5" y="4" width="6.5" height="28" rx="3.25" fill="url(#khoihub-k-stem)" />
          {/* Upper diagonal prism arm */}
          <path
            d="M15.2 18.2L26.4 5.8C27.5 4.6 29.4 4.6 30.5 5.8C31.5 6.9 31.5 8.6 30.4 9.7L21.5 19.2L30.8 26.8C32.0 27.8 32.1 29.6 31.0 30.8C29.9 31.9 28.0 32.0 26.8 31.0L15.1 21.6C14.0 20.7 14.0 19.2 15.2 18.2Z"
            fill="url(#khoihub-k-wing)"
          />
          {/* Subtle glass glint dot */}
          <circle cx="8.25" cy="8.2" r="1.4" fill="white" fillOpacity="0.85" />
        </svg>
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="font-semibold tracking-[0.14em] text-[15px] text-[var(--kh-text-primary)]">
            KHOIHUB
          </span>
          {subtitle && (
            <span className="mt-1 text-[10px] font-medium tracking-[0.16em] uppercase text-[var(--kh-accent)]">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Global SVG Optical Refraction Filters (Liquid Glass OS27)
// ---------------------------------------------------------------------------

export function LiquidGlassSvgFilters() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: "fixed", pointerEvents: "none" }}
      aria-hidden="true"
    >
      <defs>
        <filter
          id="khoihub-liquid-refract"
          x="-5%"
          y="-5%"
          width="110%"
          height="110%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.008 0.012"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2.5" result="smoothNoise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothNoise"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Theme Engine (System / Dark / Light)
// ---------------------------------------------------------------------------

export type ThemeMode = "system" | "dark" | "light";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "dark" | "light";
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "dark",
  setTheme: () => {},
});

const STORAGE_KEY = "khoihub_theme_mode";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">("dark");

  const applyResolved = useCallback((mode: ThemeMode) => {
    if (typeof window === "undefined") return;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const resolved: "dark" | "light" =
      mode === "system" ? (prefersDark ? "dark" : "light") : mode;
    setResolvedTheme(resolved);
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.classList.toggle("dark", resolved === "dark");
    root.classList.toggle("light", resolved === "light");
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
    const initial: ThemeMode =
      saved === "dark" || saved === "light" || saved === "system" ? saved : "system";
    setThemeState(initial);
    applyResolved(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const current = (window.localStorage.getItem(STORAGE_KEY) as ThemeMode) || "system";
      if (current === "system") {
        applyResolved("system");
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [applyResolved]);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, mode);
      }
      applyResolved(mode);
    },
    [applyResolved]
  );

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const options: { id: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { id: "light", label: "Light", Icon: Sun },
    { id: "system", label: "Auto", Icon: Laptop },
    { id: "dark", label: "Dark", Icon: Moon },
  ];

  return (
    <div
      className="inline-flex items-center p-1 rounded-full liquid-pill-subtle gap-0.5"
      role="radiogroup"
      aria-label="Theme selector"
    >
      {options.map(({ id, label, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            title={label}
            onClick={() => setTheme(id)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-full transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kh-accent)]",
              compact ? "h-8 w-8" : "h-8 px-2.5 text-xs font-medium",
              active
                ? "liquid-pill-active text-[var(--kh-text-primary)]"
                : "text-[var(--kh-text-muted)] hover:text-[var(--kh-text-primary)]"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {!compact && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Liquid Glass Surfaces & Primitives
// ---------------------------------------------------------------------------

interface LiquidCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  elevated?: boolean;
  children: React.ReactNode;
}

export function LiquidCard({
  interactive = false,
  elevated = false,
  className,
  children,
  onMouseMove,
  ...rest
}: LiquidCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactive && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      ref.current.style.setProperty("--gx", `${x.toFixed(1)}%`);
      ref.current.style.setProperty("--gy", `${y.toFixed(1)}%`);
    }
    onMouseMove?.(e);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className={cn(
        "liquid-glass relative rounded-[26px]",
        elevated && "liquid-glass-elevated",
        interactive && "liquid-glass-interactive",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

interface LiquidButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "glass" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function LiquidButton({
  variant = "glass",
  size = "md",
  className,
  children,
  ...rest
}: LiquidButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-medium rounded-full transition-all duration-200 cursor-pointer select-none disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kh-accent)] active:scale-[0.98]",
        size === "sm" && "h-9 px-3.5 text-xs",
        size === "md" && "h-11 px-5 text-sm",
        size === "lg" && "h-13 px-7 text-base font-semibold",
        variant === "primary" && "liquid-btn-primary text-white",
        variant === "glass" && "liquid-btn-glass text-[var(--kh-text-primary)]",
        variant === "ghost" &&
          "bg-transparent hover:bg-[var(--kh-hover)] text-[var(--kh-text-secondary)] hover:text-[var(--kh-text-primary)]",
        variant === "danger" && "liquid-btn-danger text-red-500 dark:text-red-300",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

interface LiquidBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "neutral" | "accent" | "success" | "warning" | "danger" | "hdr";
}

export function LiquidBadge({
  tone = "neutral",
  className,
  children,
  ...rest
}: LiquidBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide border backdrop-blur-md",
        tone === "neutral" &&
          "bg-[var(--kh-chip-bg)] border-[var(--kh-border)] text-[var(--kh-text-secondary)]",
        tone === "accent" &&
          "bg-blue-500/15 border-blue-400/35 text-blue-600 dark:text-blue-300",
        tone === "success" &&
          "bg-emerald-500/15 border-emerald-400/35 text-emerald-700 dark:text-emerald-300",
        tone === "warning" &&
          "bg-amber-500/15 border-amber-400/35 text-amber-700 dark:text-amber-300",
        tone === "danger" &&
          "bg-rose-500/15 border-rose-400/35 text-rose-700 dark:text-rose-300",
        tone === "hdr" &&
          "bg-gradient-to-r from-amber-500/20 via-fuchsia-500/20 to-cyan-500/20 border-amber-400/40 text-amber-700 dark:text-amber-200",
        className
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function LiquidProgressBar({
  value,
  indeterminate = false,
  className,
}: {
  value: number;
  indeterminate?: boolean;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value || 0));
  return (
    <div
      className={cn(
        "relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--kh-progress-track)] border border-[var(--kh-border)]",
        className
      )}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300 ease-out liquid-progress-fill",
          indeterminate && "animate-pulse w-full opacity-75"
        )}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </div>
  );
}
