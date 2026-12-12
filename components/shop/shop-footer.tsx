import Link from "next/link";

export function ShopFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6 lg:px-8">
        <span className="font-bold tracking-tight text-foreground">nice find</span>
        <span className="ml-auto flex gap-5">
          <Link href="/shop/about" className="hover:text-foreground hover:underline">
            About
          </Link>
          <Link href="/login" className="hover:text-foreground hover:underline">
            Staff
          </Link>
        </span>
      </div>
    </footer>
  );
}
