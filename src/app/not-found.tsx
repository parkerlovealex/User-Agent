import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="public-page">
      <section className="panel notice">
        <h1>Link unavailable</h1>
        <p>This address is inactive or no longer exists.</p>
        <Link href="/">Application home</Link>
      </section>
    </main>
  );
}
