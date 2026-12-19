"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        We could not load this page. Try again, and if it keeps happening, contact support.
      </p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p> : null}
      <Button onClick={reset} variant="outline" className="mt-5">
        <RotateCcw />
        Try again
      </Button>
    </div>
  );
}
