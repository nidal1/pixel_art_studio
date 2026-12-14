"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";

import { useTheme, type Theme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; label: string; icon: typeof SunIcon }[] = [
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "light", label: "Light", icon: SunIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn("flex items-center gap-1", className)}
    >
      {OPTIONS.map((option) => {
        const active = theme === option.value;
        return (
          <Button
            key={option.value}
            role="radio"
            aria-checked={active}
            variant={active ? "default" : "outline"}
            size="sm"
            onClick={() => setTheme(option.value)}
          >
            <option.icon />
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
