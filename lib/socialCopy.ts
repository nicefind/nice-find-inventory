import type { Item } from "./types";
import { aud } from "./types";
import { instagramHashtags } from "./platformCopy";

/** Draft an Instagram caption from an item's details. Plain, editable text —
 *  the user posts it from their phone; this app never publishes anything. */
export function draftInstagramCaption(item: Item): string {
  const parts: string[] = [];
  parts.push(item.title);
  parts.push("");
  if (item.description) parts.push(item.description);
  const details = [item.eraBrand, item.condition].filter(Boolean).join(" · ");
  if (details) {
    parts.push("");
    parts.push(details);
  }
  if (item.askingPrice) {
    parts.push("");
    parts.push(`Asking ${aud(item.askingPrice)} — find it via the link in bio.`);
  }
  parts.push("");
  parts.push("From Nice Find — vintage collectables, Adelaide.");
  return parts.join("\n");
}
