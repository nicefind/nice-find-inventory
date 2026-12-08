import type { Metadata } from "next";
import { ShopHeader } from "@/components/shop/shop-header";
import { ShopFooter } from "@/components/shop/shop-footer";

export const metadata: Metadata = {
  title: "Nice Find — Vintage collectables, Adelaide",
  description:
    "Nice Find is a vintage collectables shop in Adelaide. Diecast, 80s and 90s toys, books and cards — hand-picked, one of one, for sale on eBay and Facebook Marketplace.",
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <ShopHeader />
      <main className="flex-1">{children}</main>
      <ShopFooter />
    </div>
  );
}
