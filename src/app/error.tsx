"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="panel">
      <h1>Something went wrong</h1>
      <p>Homeroom couldn't finish loading this page.</p>
      <button className="button" type="button" onClick={() => reset()}>
        Try again
      </button>
    </section>
  );
}
