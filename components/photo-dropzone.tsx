"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Shared photo upload: tap or drag-drop. Replaces native file inputs. */
export function PhotoDropzone({
  id,
  label,
  hint,
  uploading = false,
  onFiles,
  compact = false,
}: {
  id: string;
  label: string;
  hint?: string;
  uploading?: boolean;
  onFiles: (files: FileList | null) => void;
  compact?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div>
      <input
        id={id}
        type="file"
        accept="image/*"
        multiple
        className="peer sr-only"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-dashed px-4 text-center transition-colors",
          compact ? "py-5" : "py-9",
          dragging
            ? "border-brand bg-brand/5"
            : "border-foreground/20 hover:border-foreground/40 hover:bg-muted/50",
          uploading && "pointer-events-none opacity-60",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
        )}
      >
        <ImagePlus className={cn("text-muted-foreground", compact ? "size-6" : "size-8")} />
        <span className="text-sm font-medium">{uploading ? "Uploading…" : label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </label>
    </div>
  );
}
