import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "About — Nice Find",
  description:
    "Nice Find is an Australian father-and-son shop for collectable curios — vintage oddities, promotions and nostalgic icons, carefully curated.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <Link
        href="/shop"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to shop
      </Link>

      <h1 className="mt-8 text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
        A father, a son, <span className="text-brand">and a habit.</span>
      </h1>

      <div className="mt-8 grid gap-5 text-lg leading-relaxed text-muted-foreground">
        <p>
          Nice Find is an Australian father-and-son business built on a shared
          weakness: we can&apos;t walk past a good find.
        </p>
        <p>
          We hunt down collectable curios — vintage oddities, promotions and
          nostalgic icons — and curate them properly. If it isn&apos;t
          something we&apos;d keep, it doesn&apos;t make the shop.
        </p>
        <p>
          Looking for something in particular, or just want to talk finds?{" "}
          <a
            href="https://www.instagram.com/nicefind.curio"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-brand underline-offset-4 hover:underline"
          >
            Get in touch on Instagram
          </a>
          .
        </p>
      </div>
    </div>
  );
}
