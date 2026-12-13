import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import FormField from '../components/FormField.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import LoadingState, { ErrorMessage } from '../components/LoadingState.jsx';
import { formatDateTime, formatMoney, toLocalInput } from '../utils/format.js';

const EMPTY_FORM = { eventCode: '', name: '', venue: '', category: '', startsAt: '', ticketPrice: '', totalSeats: '' };
const PAGE_SIZE = 10;

function validate(f, editing) {
  const errors = {};
  ['eventCode', 'name', 'venue', 'category'].forEach((k) => { if (!f[k].trim()) errors[k] = 'Required.'; });
  if (!f.startsAt || Number.isNaN(new Date(f.startsAt).getTime())) errors.startsAt = 'Choose a valid date and time.';
  if (f.ticketPrice === '' || !Number.isFinite(Number(f.ticketPrice)) || Number(f.ticketPrice) < 0) errors.ticketPrice = 'Enter a price of 0 or more.';
  if (!editing && (!Number.isInteger(Number(f.totalSeats)) || Number(f.totalSeats) < 1)) errors.totalSeats = 'Enter a whole number, at least 1.';
  return errors;
}

export default function AdminDashboard() {
  const { showToast } = useToast();
  const [events, setEvents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 0, totalItems: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [seatInputs, setSeatInputs] = useState({});

  async function load(targetPage = page) {
    setLoading(true);
    try {
      const result = await api.getEvents({ page: targetPage, limit: PAGE_SIZE });
      setEvents(result.data);
      setPagination(result.pagination);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(page); }, [page]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const reset = () => { setForm(EMPTY_FORM); setEditingId(null); setErrors({}); };

  async function run(action, successMessage) {
    setError('');
    setSaving(true);
    try {
      await action();
      showToast(successMessage);
      await load();
      return true;
    } catch (err) {
      showToast(err.message, { type: 'error' });
      return false;
    }
    finally { setSaving(false); }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validate(form, Boolean(editingId));
    setErrors(found);
    if (Object.keys(found).length) return;
    const ok = await run(() => (editingId ? api.updateEvent(editingId, form) : api.createEvent(form)), editingId ? 'Event updated.' : 'Event created.');
    if (ok) reset();
  }

  function startEdit(event) {
    setEditingId(event.id);
    setForm({ ...event, startsAt: toLocalInput(event.startsAt), ticketPrice: String(event.ticketPrice), totalSeats: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const event = pendingDelete;
    setPendingDelete(null);
    await run(() => api.deleteEvent(event.id), 'Event deleted.');
  }

  async function handleAddSeats(event) {
    const seats = Number(seatInputs[event.id]);
    if (!Number.isInteger(seats) || seats < 1) {
      showToast('Enter a whole number of seats, at least 1.', { type: 'error' });
      return;
    }
    if (await run(() => api.addSeats(event.id, seats), `Added ${seats} seats to ${event.name}.`)) setSeatInputs({ ...seatInputs, [event.id]: '' });
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl text-forest">Admin dashboard</h1>
      <div className="mt-4"><ErrorMessage message={error} /></div>

      <form onSubmit={handleSubmit} noValidate className="card mt-6 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
        <h2 className="text-xl text-forest sm:col-span-2 lg:col-span-3">{editingId ? 'Edit event' : 'Add an event'}</h2>
        <FormField label="Event code" value={form.eventCode} onChange={set('eventCode')} error={errors.eventCode} />
        <FormField label="Name" value={form.name} onChange={set('name')} error={errors.name} />
        <FormField label="Venue" value={form.venue} onChange={set('venue')} error={errors.venue} />
        <FormField label="Category" value={form.category} onChange={set('category')} error={errors.category} hint="For example concert, conference, sports, theatre." />
        <FormField label="Starts at" type="datetime-local" value={form.startsAt} onChange={set('startsAt')} error={errors.startsAt} />
        <FormField label="Ticket price" type="number" min="0" step="0.01" value={form.ticketPrice} onChange={set('ticketPrice')} error={errors.ticketPrice} />
        {!editingId ? (
          <FormField label="Total seats" type="number" min="1" step="1" value={form.totalSeats} onChange={set('totalSeats')} error={errors.totalSeats} />
        ) : (
          <p className="self-center text-sm text-muted">Inventory is managed separately with Add seats.</p>
        )}
        <div className="flex items-end gap-3">
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create event'}</button>
          {editingId && <button type="button" className="btn-outline" onClick={reset}>Cancel edit</button>}
        </div>
      </form>

      <h2 className="mb-4 mt-10 text-2xl text-forest">Event inventory</h2>
      {loading ? <LoadingState /> : events.length === 0 ? (
        <p className="card p-6 text-muted">No upcoming events to manage.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>{['Event', 'Starts', 'Price', 'Seats left', 'Add seats', ''].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3"><p className="font-medium">{event.name}</p><p className="text-xs text-muted">{event.eventCode} · {event.venue}</p></td>
                  <td className="px-4 py-3">{formatDateTime(event.startsAt)}</td>
                  <td className="px-4 py-3">{formatMoney(event.ticketPrice)}</td>
                  <td className="px-4 py-3">{event.availableSeats} / {event.totalSeats}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <input aria-label={`Seats to add to ${event.name}`} type="number" min="1" className="input w-20 py-1.5" value={seatInputs[event.id] ?? ''}
                        disabled={saving} onChange={(e) => setSeatInputs({ ...seatInputs, [event.id]: e.target.value })} />
                      <button className="btn-outline py-1.5" disabled={saving} onClick={() => handleAddSeats(event)}>Add</button>
                    </div>
                  </td>
                  <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                    <button className="btn-outline py-1.5" disabled={saving} onClick={() => startEdit(event)}>Edit</button>
                    <button className="btn-outline py-1.5 text-red-700" disabled={saving} onClick={() => setPendingDelete(event)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && pagination.totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between" aria-label="Admin event pages">
          <p className="text-sm text-muted">Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} events</p>
          <div className="flex gap-2">
            <button className="btn-outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
            <button className="btn-outline" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>Next</button>
          </div>
        </nav>
      )}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this event?"
        description={pendingDelete ? `"${pendingDelete.name}" will be removed only if it has no booking history. Events with bookings are protected.` : ''}
        confirmLabel="Delete event"
        confirmingLabel="Deleting…"
        confirmBusy={saving}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </main>
  );
}
