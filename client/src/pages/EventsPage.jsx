import { useEffect, useState } from 'react';
import { api, isMockEventMode, mockEventApi } from '../services/api.js';
import SearchBar from '../components/SearchBar.jsx';
import CategoryFilter from '../components/CategoryFilter.jsx';
import EventCard from '../components/EventCard.jsx';
import LoadingState, { EmptyState, ErrorMessage } from '../components/LoadingState.jsx';

const DEFAULT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];

export default function EventsPage() {
  const [filters, setFilters] = useState({
    name: '',
    venue: '',
    category: '',
    dateFrom: '',
    dateTo: '',
    minPrice: '',
    maxPrice: '',
    sortBy: 'startsAt',
    sortOrder: 'asc',
  });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 9, totalItems: 0, totalPages: 0 });
  const [events, setEvents] = useState([]);
  const [knownCategories, setKnownCategories] = useState(DEFAULT_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const hasFilters = Object.entries(filters).some(([key, value]) => (
          !['sortBy', 'sortOrder'].includes(key) && value !== ''
        ));
        const eventsApi = isMockEventMode ? mockEventApi : api;
        const result = hasFilters
          ? await eventsApi.searchEvents({ ...filters, page, limit: 9, signal: controller.signal })
          : await eventsApi.getEvents({ page, limit: 9, sortBy: filters.sortBy, sortOrder: filters.sortOrder, signal: controller.signal });
        setEvents(result.data);
        setPagination(result.pagination);
        setKnownCategories((previous) => [...new Set([...previous, ...result.data.map((event) => event.category)])]);
        setError('');
      } catch (err) {
        if (err.name !== 'AbortError') setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, page]);

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-8 pt-14">
        <h1 className="max-w-2xl text-4xl text-forest sm:text-6xl">Find your next experience.</h1>
        <p className="mt-4 max-w-xl text-lg text-muted">Concerts, conferences, matches and plays. Pick a date, choose your seats, and book in a minute.</p>
        <div className="mt-8 max-w-xl"><SearchBar value={filters.name} onChange={(value) => updateFilter('name', value)} /></div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16" aria-labelledby="upcoming-heading">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h2 id="upcoming-heading" className="text-2xl text-forest">Upcoming events</h2>
          <CategoryFilter categories={knownCategories} selected={filters.category} onSelect={(value) => updateFilter('category', value)} />
        </div>
        <div className="card mb-6 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">Venue
            <input className="input mt-1.5" value={filters.venue} onChange={(event) => updateFilter('venue', event.target.value)} placeholder="Search venue" />
          </label>
          <label className="text-sm font-medium">From
            <input className="input mt-1.5" type="date" value={filters.dateFrom} onChange={(event) => updateFilter('dateFrom', event.target.value)} />
          </label>
          <label className="text-sm font-medium">To
            <input className="input mt-1.5" type="date" value={filters.dateTo} onChange={(event) => updateFilter('dateTo', event.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-medium">Min price
              <input className="input mt-1.5" type="number" min="0" step="0.01" value={filters.minPrice} onChange={(event) => updateFilter('minPrice', event.target.value)} />
            </label>
            <label className="text-sm font-medium">Max price
              <input className="input mt-1.5" type="number" min="0" step="0.01" value={filters.maxPrice} onChange={(event) => updateFilter('maxPrice', event.target.value)} />
            </label>
          </div>
          <label className="text-sm font-medium">Sort by
            <select className="input mt-1.5" value={filters.sortBy} onChange={(event) => updateFilter('sortBy', event.target.value)}>
              <option value="startsAt">Start date</option>
              <option value="ticketPrice">Ticket price</option>
              <option value="name">Event name</option>
            </select>
          </label>
          <label className="text-sm font-medium">Order
            <select className="input mt-1.5" value={filters.sortOrder} onChange={(event) => updateFilter('sortOrder', event.target.value)}>
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </label>
        </div>
        <ErrorMessage message={error} />
        {loading ? <LoadingState label="Loading events…" /> : events.length === 0 && !error ? (
          <EmptyState title="No events found">Try a different search or clear the category filter.</EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => <EventCard key={event.id} event={event} />)}
          </div>
        )}
        {!loading && pagination.totalPages > 0 && (
          <nav className="mt-8 flex items-center justify-between" aria-label="Event pages">
            <p className="text-sm text-muted">Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} events</p>
            <div className="flex gap-2">
              <button className="btn-outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <button className="btn-outline" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>Next</button>
            </div>
          </nav>
        )}
      </section>
    </>
  );
}
