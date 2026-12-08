import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center px-4 py-8">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nice-find-logo.jpg" alt="Nice Find logo" className="h-16 w-16 rounded-full object-cover" />
          <CardTitle className="text-2xl">nice find</CardTitle>
          <CardDescription>Vintage collectables · Adelaide</CardDescription>
        </CardHeader>
        <CardContent>
          <form action="/api/login" method="post" className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="code">Passcode</Label>
              <Input
                id="code"
                name="code"
                type="password"
                autoFocus
                autoComplete="current-password"
                placeholder="Your passcode"
              />
            </div>
            {sp.error && (
              <p className="text-sm font-medium text-destructive">Wrong code — try again.</p>
            )}
            <Button type="submit" className="w-full">
              Unlock
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-muted-foreground">
            This inventory is private. Enter the passcode to open it.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
