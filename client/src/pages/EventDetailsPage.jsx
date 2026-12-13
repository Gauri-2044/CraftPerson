import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, isMockEventMode, mockEventApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { eventStatus } from '../components/EventCard.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import LoadingState, { EmptyState, ErrorMessage } from '../components/LoadingState.jsx';
import { formatDateTime, formatMoney } from '../utils/format.js';

export default function EventDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const initialEvent = location.state?.event;
  const [event, setEvent] = useState(initialEvent ?? null);
  const [loading, setLoading] = useState(!initialEvent);
  const [loadError, setLoadError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [booking, setBooking] = useState(false);
  const eventsApi = isMockEventMode ? mockEventApi : api;

  async function loadEvent(signal) {
    const result = await eventsApi.getEvents({ page: 1, limit: 100, signal });
    const found = result.data.find((item) => String(item.id) === id);
    return found ?? initialEvent ?? null;
  }

  useEffect(() => {
    let active = true;
    setEvent(initialEvent ?? null);
    setLoadError('');
    if (initialEvent) {
      setLoading(false);
      return () => { active = false; };
    }

    const controller = new AbortController();
    setLoading(true);
    loadEvent(controller.signal).then((found) => {
      if (active) setEvent(found);
    }).catch((err) => {
      if (active && err.name !== 'AbortError' && !initialEvent) setLoadError(err.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [id, initialEvent?.id]);

  if (loading) return <LoadingState label="Loading event…" />;
  if (loadError) return <main className="mx-auto max-w-2xl px-4 py-14"><ErrorMessage message={loadError} /></main>;
  if (!event) return <main className="mx-auto max-w-2xl px-4 py-14"><EmptyState title="Event not found"><Link to="/" className="underline">Back to events</Link></EmptyState></main>;

  const status = eventStatus(event);
  const canBook = !isMockEventMode && status.bookable;
  const quantityError = !Number.isInteger(quantity) || quantity < 1 ? 'Enter a whole number, at least 1.'
    : quantity > event.availableSeats ? `Only ${event.availableSeats} seats are available.` : '';

  async function handleBook() {
    if (!user) return navigate('/login', { state: { from: `/events/${id}` } });
    setBooking(true);
    try {
      const result = await api.bookTickets(event.id, quantity);
      showToast(`Booked ${quantity} ticket${quantity > 1 ? 's' : ''} for ${formatMoney(result.booking.totalPrice)}. See them in My bookings.`);
      setQuantity(1);
      try {
        const refreshedEvent = await loadEvent();
        if (refreshedEvent) setEvent(refreshedEvent);
      } catch {
        showToast('Your booking succeeded, but availability could not be refreshed. Reload to see current seats.', { type: 'error' });
      }
    } catch (err) {
      showToast(err.message, { type: 'error' });
    } finally {
      setBooking(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12 md:grid-cols-[1fr_340px]">
      <section>
        <Link to="/" className="text-sm text-muted underline">All events</Link>
        <p className="mt-6 text-sm capitalize text-muted">{event.category}</p>
        <h1 className="mt-1 text-4xl text-forest">{event.name}</h1>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="card p-4"><dt className="text-sm text-muted">Venue</dt><dd className="mt-1 font-medium">{event.venue}</dd></div>
          <div className="card p-4"><dt className="text-sm text-muted">Date and time</dt><dd className="mt-1 font-medium">{formatDateTime(event.startsAt)}</dd></div>
          <div className="card p-4"><dt className="text-sm text-muted">Ticket price</dt><dd className="mt-1 font-medium">{formatMoney(event.ticketPrice)}</dd></div>
          <div className="card p-4"><dt className="text-sm text-muted">Availability</dt><dd className="mt-1 font-medium">{status.label}</dd></div>
        </dl>
      </section>

      <aside className="card h-fit space-y-4 p-6" aria-label="Book tickets">
        {isMockEventMode ? (
          <>
            <h2 className="text-xl text-forest">Sample event</h2>
            <p className="text-sm text-muted">Sample events are for browsing only. Booking is disabled.</p>
          </>
        ) : (
          <>
            <h2 className="text-xl text-forest">Book tickets</h2>
            <div>
              <label htmlFor="quantity" className="mb-1.5 block text-sm font-medium">Number of tickets</label>
              <input id="quantity" type="number" min="1" max={event.availableSeats} step="1" className="input" disabled={!canBook}
                value={Number.isNaN(quantity) ? '' : quantity} onChange={(e) => setQuantity(e.target.valueAsNumber)} aria-invalid={Boolean(quantityError)} />
              {canBook && quantityError && <p className="mt-1 text-xs text-red-700">{quantityError}</p>}
            </div>
            <p className="flex justify-between border-t border-line pt-4 text-sm">
              <span className="text-muted">Estimated total</span>
              <span className="font-medium">{quantityError ? '—' : formatMoney(quantity * event.ticketPrice)}</span>
            </p>
            <button className="btn-primary w-full" onClick={handleBook} disabled={!canBook || Boolean(quantityError) || booking}>
              {!status.bookable ? status.label : booking ? 'Booking…' : user ? 'Book tickets' : 'Log in to book'}
            </button>
            <p className="text-xs text-muted">The final price is confirmed by the server when you book.</p>
          </>
        )}
      </aside>
    </main>
  );
}
