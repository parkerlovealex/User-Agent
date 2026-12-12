"use client";
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main id="main">
          <h1>Temporarily unavailable</h1>
          <button onClick={reset}>Try again</button>
        </main>
      </body>
    </html>
  );
}
