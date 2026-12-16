import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-20">
      <section className="card px-6 py-12 text-center sm:px-10">
        <p className="text-sm font-semibold uppercase tracking-widest text-muted">Error 404</p>
        <h1 className="mt-3 text-3xl text-forest">We can’t find that page</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">
          The link may be incorrect or the page may have moved. Head back to events to find what you’re looking for.
        </p>
        <Link to="/" className="btn-primary mt-7 inline-flex">
          Browse events
        </Link>
      </section>
    </main>
  );
}
