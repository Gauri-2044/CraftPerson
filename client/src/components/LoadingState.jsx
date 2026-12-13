export default function LoadingState({ label = 'Loading…' }) {
  return <p role="status" className="py-12 text-center text-muted">{label}</p>;
}

export function ErrorMessage({ message }) {
  if (!message) return null;
  return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{message}</p>;
}

export function SuccessMessage({ message }) {
  if (!message) return null;
  return <p role="status" className="rounded-xl border border-line bg-lime/40 px-4 py-3 text-sm text-forest">{message}</p>;
}

export function EmptyState({ title, children }) {
  return (
    <div className="card px-6 py-12 text-center">
      <h3 className="text-xl text-forest">{title}</h3>
      {children && <p className="mt-2 text-muted">{children}</p>}
    </div>
  );
}
