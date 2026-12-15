import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel">
      <h1>That page isn't on the shelf</h1>
      <p>The plan may have been removed, or the address is off.</p>
      <Link className="button" href="/">
        Back to decks
      </Link>
    </section>
  );
}
