import Link from "next/link";

export function ShopFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6 lg:px-8">
        <span className="font-bold tracking-tight text-foreground">nice find</span>
        <Link href="/login" className="ml-auto hover:text-foreground hover:underline">
          Staff
        </Link>
      </div>
    </footer>
  );
}
