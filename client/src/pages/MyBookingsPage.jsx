import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import LoadingState, { EmptyState, ErrorMessage } from '../components/LoadingState.jsx';
import { formatDateTime, formatMoney } from '../utils/format.js';

export default function MyBookingsPage() {
  const { showToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [pendingCancel, setPendingCancel] = useState(null);

  async function load() {
    try { setBookings(await api.getMyBookings()); setError(''); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function confirmCancel() {
    if (!pendingCancel) return;
    const booking = pendingCancel;
    setCancellingId(booking.id);
    setError('');
    try {
      await api.cancelBooking(booking.id);
      setPendingCancel(null);
      showToast(`Booking #${booking.id} cancelled. Your tickets were released.`);
      await load();
    } catch (err) {
      setPendingCancel(null);
      showToast(err.message, { type: 'error' });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl text-forest">My bookings</h1>
      <div className="mt-4"><ErrorMessage message={error} /></div>
      {loading ? <LoadingState label="Loading your bookings…" /> : bookings.length === 0 && !error ? (
        <div className="mt-6"><EmptyState title="No bookings yet"><Link to="/" className="underline">Browse upcoming events</Link></EmptyState></div>
      ) : (
        <ul className="mt-6 space-y-4">
          {bookings.map((b) => (
            <li key={b.id} className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <h2 className="text-xl text-forest">{b.eventName}</h2>
                <p className="mt-1 text-sm text-muted">Booking #{b.id} · {b.tickets} ticket{b.tickets > 1 ? 's' : ''} · booked {formatDateTime(b.bookedAt)}</p>
                {b.venue && <p className="mt-1 text-sm text-muted">{b.venue}{b.startsAt ? ` · ${formatDateTime(b.startsAt)}` : ''}</p>}
                <p className="mt-2 font-medium">{formatMoney(b.totalPrice)} <span className="text-sm font-normal text-muted">({formatMoney(b.unitPrice)} each)</span></p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${b.status === 'confirmed' ? 'bg-lime text-forest' : 'bg-line text-muted'}`}>{b.status}</span>
                {b.canCancel && (
                  <button className="btn-outline" onClick={() => setPendingCancel(b)} disabled={cancellingId === b.id}>
                    Cancel booking
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(pendingCancel)}
        title="Cancel this booking?"
        description={pendingCancel ? `Booking #${pendingCancel.id} for ${pendingCancel.eventName} will be cancelled and its tickets released. This action cannot be undone.` : ''}
        confirmLabel="Cancel booking"
        confirmingLabel="Cancelling…"
        confirmBusy={cancellingId !== null}
        onCancel={() => setPendingCancel(null)}
        onConfirm={confirmCancel}
      />
    </main>
  );
}
