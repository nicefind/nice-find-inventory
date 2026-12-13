"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { PUBLIC_CATEGORIES } from "@/lib/public-listings";
import { cn } from "@/lib/utils";

const inputCls =
  "min-h-11 w-full rounded-xl border bg-background px-3.5 text-base outline-none focus:border-foreground/50";
const labelCls = "text-sm font-medium";

export default function FindRequestPage() {
  const [lookingFor, setLookingFor] = useState("");
  const [category, setCategory] = useState("");
  const [condition, setCondition] = useState("Any");
  const [maxPrice, setMaxPrice] = useState("");
  const [details, setDetails] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (honeypot) return;
    setState("sending");
    const supabase = getSupabase();
    if (!supabase) {
      setState("error");
      return;
    }
    const { error } = await supabase.from("find_requests").insert({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      looking_for: lookingFor.trim(),
      category,
      condition,
      max_price: maxPrice ? Number(maxPrice) : null,
      details: details.trim(),
    });
    setState(error ? "error" : "sent");
  }

  if (state === "sent") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand text-brand-foreground">
          <Check className="size-6" />
        </span>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Got it.</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          If it turns up, you&apos;re first to know.
        </p>
        <Link href="/shop" className="mt-8 inline-block font-medium text-brand hover:underline">
          Back to shop
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <Link href="/shop" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to shop
      </Link>
      <h1 className="mt-8 text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
        Tell us what <span className="text-brand">you&apos;re hunting.</span>
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        We source vintage oddities, promotions and nostalgic icons. If we find
        yours, you&apos;ll hear from us first.
      </p>

      <form onSubmit={submit} className="mt-10 grid gap-6">
        <div className="grid gap-2">
          <label htmlFor="fr-what" className={labelCls}>What are you after?</label>
          <input id="fr-what" required value={lookingFor} onChange={(e) => setLookingFor(e.target.value)}
            placeholder="e.g. 1985 MOTU Battle Cat, complete" className={inputCls} />
        </div>

        <div className="grid gap-2">
          <span className={labelCls}>Category <span className="font-normal text-muted-foreground">(optional)</span></span>
          <div className="flex flex-wrap gap-2">
            {PUBLIC_CATEGORIES.map((c) => (
              <button key={c} type="button" onClick={() => setCategory(category === c ? "" : c)}
                className={cn("min-h-10 rounded-full border px-4 text-sm font-medium",
                  category === c ? "border-foreground bg-foreground text-background" : "text-muted-foreground")}>
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="grid gap-2">
            <span className={labelCls}>Condition you&apos;re happy with</span>
            <div className="flex gap-2">
              {["Mint", "Good", "Any"].map((c) => (
                <button key={c} type="button" onClick={() => setCondition(c)}
                  className={cn("min-h-10 flex-1 rounded-full border px-3 text-sm font-medium",
                    condition === c ? "border-foreground bg-foreground text-background" : "text-muted-foreground")}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <label htmlFor="fr-max" className={labelCls}>
              Most you&apos;d pay, delivered <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <div className="relative">
              <span className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground">$</span>
              <input id="fr-max" inputMode="decimal" value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="150" className={cn(inputCls, "pl-7")} />
            </div>
          </div>
        </div>

        <div className="grid gap-2">
          <label htmlFor="fr-details" className={labelCls}>
            Anything else <span className="font-normal text-muted-foreground">(variant, year, must-haves)</span>
          </label>
          <textarea id="fr-details" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} className={cn(inputCls, "py-3")} />
        </div>

        <div className="grid gap-6 border-t pt-6 sm:grid-cols-2">
          <div className="grid gap-2">
            <label htmlFor="fr-name" className={labelCls}>Your name</label>
            <input id="fr-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div className="grid gap-2">
            <label htmlFor="fr-email" className={labelCls}>Email</label>
            <input id="fr-email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
        </div>
        <div className="grid gap-2">
          <label htmlFor="fr-phone" className={labelCls}>
            Phone <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input id="fr-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
        </div>

        <input type="text" value={honeypot} onChange={(e) => setHoneypot(e.target.value)}
          className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />

        {state === "error" && (
          <p className="text-sm font-medium text-brand">
            That didn&apos;t go through — try again, or message us on Instagram.
          </p>
        )}
        <button type="submit" disabled={state === "sending"}
          className="min-h-12 rounded-full bg-foreground text-base font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50">
          {state === "sending" ? "Sending…" : "Send request"}
        </button>
        <p className="text-center text-sm text-muted-foreground">
          Free, no account. Your details are only used to contact you about your request.
        </p>
      </form>
    </div>
  );
}
