"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section id="main" role="alert" className="panel notice">
      <h1>Temporarily unavailable</h1>
      <p>The requested page could not be loaded.</p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
