import type { Metadata } from "next";
import { ShopHeader } from "@/components/shop/shop-header";
import { ShopFooter } from "@/components/shop/shop-footer";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "Nice Find — Vintage collectables",
  description:
    "Vintage diecast, toys, books and cards. Found, not stocked — one of one, sold on eBay and Depop.",
};

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  // The public shop is light mode only — no toggle, no dark theme here.
  // forcedTheme overrides the stored/system theme for this subtree only;
  // the private dashboard keeps its own toggle and dark mode.
  return (
    <ThemeProvider forcedTheme="light">
      <div className="flex min-h-svh flex-col bg-background text-foreground">
        <ShopHeader />
        <main className="flex-1">{children}</main>
        <ShopFooter />
      </div>
    </ThemeProvider>
  );
}
