import Link from "next/link";

export function ShopFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6 lg:px-8">
        <span className="font-bold tracking-tight text-foreground">nice find</span>
        <span>One of one. No restocks.</span>
        <span>Buy on eBay or Depop.</span>
        <span className="ml-auto flex gap-5">
          <Link href="/shop?category=Diecast%20%26%20Models" className="hover:text-foreground hover:underline">
            Diecast
          </Link>
          <Link href="/shop?category=Toys%20%26%20Figures" className="hover:text-foreground hover:underline">
            Toys
          </Link>
          <Link href="/login" className="hover:text-foreground hover:underline">
            Staff
          </Link>
          <a
            href="https://www.instagram.com/nicefind.curio"
            target="_blank"
            rel="noreferrer"
            className="hover:text-foreground hover:underline"
          >
            Instagram
          </a>
        </span>
      </div>
    </footer>
  );
}
