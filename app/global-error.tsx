"use client";

import "./globals.css";

/**
 * The last resort: shown when the root layout itself fails. It replaces the whole
 * document, so it brings its own html and body and uses plain styles.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
        <title>Something went wrong</title>
        <main role="alert" className="flex max-w-md flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-bold">The site didn&rsquo;t load</h1>
          <p className="text-muted-foreground">Something went wrong on my side. Trying again usually fixes it.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => retry()} className="btn btn-solid">
              Try again
            </button>
            <a href="/" className="btn btn-line">
              Home page
            </a>
          </div>
          {digest && <p className="text-xs text-muted-foreground">Reference: {digest}</p>}
        </main>
      </body>
    </html>
  );
}
