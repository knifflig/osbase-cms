"use client";

// An error in a root layout itself: replaces the whole document, so it brings its own <html>.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "4rem 1.5rem",
          maxWidth: "40rem",
          margin: "auto",
        }}
      >
        <h1>Something went wrong</h1>
        <p>The site could not be shown.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </body>
    </html>
  );
}
