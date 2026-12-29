"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/shoot";

/** Copy action with an in-place "Copied" state — recognition over recall,
 *  no toast hunt. One component for every copy row. */
export function CopyButton(props: {
  label: ReactNode;
  text: string;
  disabled?: boolean;
  variant?: "default" | "outline" | "ghost";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <Button
      type="button"
      variant={props.variant ?? "outline"}
      className={props.className}
      disabled={props.disabled || !props.text}
      aria-live="polite"
      onClick={() =>
        void copyText(props.text).then((ok) => {
          if (!ok) {
            toast.error("Could not copy — select the text manually");
            return;
          }
          setCopied(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 2000);
        })
      }
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : props.label}
    </Button>
  );
}
