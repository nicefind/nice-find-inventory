import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPin, Package, Search, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function ShopAboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        Nice Find, in plain English.
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
        Nice Find is a small vintage collectables shop run from Adelaide,
        South Australia. It started the way most good collections start —
        weekend markets, garage sales and late-night Marketplace deep-dives —
        and it still runs on the same rule: genuinely 80s and 90s, dated,
        branded and collectable. Not just cheap. Not just old.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: Search,
            title: "The hunt",
            body: "Stock comes from markets, estate sales and generic listings where the bargains hide — diecast, 80s and 90s toys, books, Tazos and Pogs, rare Pokémon cards, and whatever else is too cool to leave behind.",
          },
          {
            icon: Package,
            title: "The check",
            body: "Every item is photographed, checked for condition and completeness, and priced against real sold prices — not wishful asking prices.",
          },
          {
            icon: ShieldCheck,
            title: "The sale",
            body: "Items sell on eBay, Facebook Marketplace or Depop. You always buy on the platform, with its buyer protection — never on this site.",
          },
        ].map((step) => (
          <Card key={step.title}>
            <CardContent className="px-5 py-5">
              <step.icon className="size-5 text-primary" />
              <p className="mt-3 font-semibold">{step.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">How buying works</h2>
      <ol className="mt-4 space-y-4">
        {[
          {
            title: "Find it here",
            body: "Browse the shop. Each listing shows its real price, condition, era and what's included.",
          },
          {
            title: "Buy it there",
            body: "Tap “View on eBay”, “View on Facebook Marketplace” or “View on Depop”. You finish the purchase on that platform, with its buyer protection and messaging.",
          },
          {
            title: "Pick it up — or post it",
            body: "Pickup is in Adelaide (Mile End or Adelaide City for most items). Postage is available on request — ask on the listing before you buy.",
          },
        ].map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
              {i + 1}
            </span>
            <div>
              <p className="font-semibold">{step.title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <h2 className="mt-12 text-2xl font-bold tracking-tight">One of one</h2>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        Almost everything here exists once. When an item sells, it&apos;s
        removed from the shop — it doesn&apos;t come back, and there
        isn&apos;t a second one in the back. If you see something you want,
        don&apos;t sit on it.
      </p>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Link href="/shop/all" className={buttonVariants({ size: "lg" })}>
          Shop all <ArrowRight className="size-4" />
        </Link>
        <a
          href="https://www.instagram.com/nicefind.curio"
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: "lg", variant: "outline" })}
        >
          @nicefind.curio on Instagram <ArrowUpRight className="size-4" />
        </a>
      </div>

      <p className="mt-10 flex items-center gap-2 text-sm text-muted-foreground">
        <MapPin className="size-4" />
        Nice Find · Adelaide, South Australia
      </p>
    </div>
  );
}
