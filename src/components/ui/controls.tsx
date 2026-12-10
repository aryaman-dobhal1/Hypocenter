"use client";

import { cn } from "@/lib/cn";
import { sound } from "@/lib/sound";

export function Toggle({ label, checked, onChange, description }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onChange(!checked);
        sound.toggle();
      }}
      className="group flex w-full items-center justify-between gap-3 text-left"
    >
      <span>
        <span className="block text-sm text-white">{label}</span>
        {description && <span className="block text-xs text-dim">{description}</span>}
      </span>
      <span className={cn("relative h-4 w-8 shrink-0 border transition-colors", checked ? "border-cyan bg-cyan/20" : "border-line-strong")}>
        <span className={cn("absolute top-0.5 h-2.5 w-2.5 transition-all", checked ? "left-[18px] bg-cyan" : "left-0.5 bg-silver")} />
      </span>
    </button>
  );
}

/** Segmented control: one choice from a few. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex border border-line", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={() => {
              onChange(o.value);
              sound.toggle();
            }}
            className={cn("num flex-1 px-2 py-1.5 text-xs transition-colors", on ? "bg-cyan/15 text-cyan" : "text-silver hover:bg-white/5 hover:text-white")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-2">
      <h2 className="wide text-[10px] font-medium text-silver">{children}</h2>
      {aside}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "ghost",
  className,
  type = "button",
  ...rest
}: { children: React.ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "outline"; className?: string; type?: "button" | "submit" } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  return (
    <button
      type={type}
      onClick={() => {
        onClick?.();
        sound.select();
      }}
      className={cn(
        "inline-flex items-center justify-center gap-2 px-4 py-2 text-sm transition-colors disabled:opacity-40",
        variant === "primary" && "bg-cyan font-medium text-obsidian hover:bg-white",
        variant === "outline" && "border border-line-strong text-white hover:border-cyan hover:text-cyan",
        variant === "ghost" && "text-silver hover:bg-white/5 hover:text-white",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
