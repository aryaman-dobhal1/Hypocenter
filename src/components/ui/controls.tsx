"use client";

import { useId } from "react";
import { motion } from "motion/react";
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

/** Segmented control: one choice from a few. The selection marker slides between options. */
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
  const id = useId();
  const current = Math.max(0, options.findIndex((o) => o.value === value));
  // ARIA radio group: one tab stop, arrow keys move the choice.
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? options.length - 1 : d ? (current + d + options.length) % options.length : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(options[to].value);
    sound.toggle();
    (e.currentTarget.children[to] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className={cn("flex bg-black/25 p-0.5 shadow-[inset_0_0_0_1px_rgb(150_190_230/0.1)]", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === current ? 0 : -1}
            title={o.title}
            onClick={() => {
              onChange(o.value);
              sound.toggle();
            }}
            className={cn("num relative flex-1 px-2 py-1.5 text-xs transition-colors duration-200", on ? "text-white" : "text-silver hover:text-white")}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                aria-hidden="true"
                transition={{ type: "spring", stiffness: 520, damping: 40 }}
                className="absolute inset-0 bg-gradient-to-b from-cyan/20 to-cyan/[0.07] shadow-[inset_0_0_0_1px_rgb(0_217_255/0.45),inset_0_-2px_0_var(--cyan)]"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center gap-2.5">
      <h2 className="flex shrink-0 items-center gap-2 text-[12.5px] font-semibold text-white/90">
        <span aria-hidden="true" className="h-2.5 w-[2px] bg-cyan/70" />
        {children}
      </h2>
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-line-strong to-transparent" />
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
