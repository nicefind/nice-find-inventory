"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

/**
 * Money field that behaves while typing: zero shows as an empty field
 * with a 0 placeholder (no stuck leading 0 to delete), and partial
 * entries like "0." or "12.5" survive keystrokes. The parent still
 * receives a number on every change. One component app-wide.
 */
export function MoneyInput(props: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  autoFocus?: boolean;
  ariaLabel?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (props.value === 0 ? "" : String(props.value));
  return (
    <Input
      id={props.id}
      type="number"
      inputMode="decimal"
      min="0"
      step="0.01"
      placeholder="0"
      autoFocus={props.autoFocus}
      aria-label={props.ariaLabel}
      value={shown}
      className="min-w-0"
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        props.onChange(Number.isFinite(n) ? n : 0);
      }}
      onBlur={() => setText(null)}
    />
  );
}
