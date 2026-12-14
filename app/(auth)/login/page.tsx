import type { Metadata } from "next";
import Link from "next/link";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <Card className="pixel-shadow-primary">
      <CardHeader>
        <CardTitle className="font-pixel text-sm">SIGN IN</CardTitle>
        <CardDescription>
          Authentication is not wired up yet. This form is a placeholder.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="pixel@studio.dev"
              disabled
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              disabled
            />
          </div>
          <button
            type="submit"
            disabled
            className="w-full cursor-not-allowed border border-dashed border-border px-4 py-2 text-center text-xs text-muted-foreground"
          >
            Signing in arrives soon
          </button>
        </form>
      </CardContent>
      <CardFooter className="justify-between text-xs text-muted-foreground">
        <span>No account? Coming soon.</span>
        <Link
          href="/dashboard"
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          Continue as guest →
        </Link>
      </CardFooter>
    </Card>
  );
}
