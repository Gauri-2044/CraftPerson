// Sample events are kept in memory and are not saved to the database.
const day = 86400000;
const iso = (offset) => new Date(Date.now() + offset * day).toISOString();

const events = [
  { id: 1, eventCode: 'JAZZ-01', name: 'Riverside Jazz Night', venue: 'Lakeview Hall', category: 'concert', startsAt: iso(7), ticketPrice: 799, totalSeats: 120, availableSeats: 42 },
  { id: 2, eventCode: 'DEV-24', name: 'Product Engineering Summit', venue: 'Orange City Centre', category: 'conference', startsAt: iso(14), ticketPrice: 1499, totalSeats: 300, availableSeats: 300 },
  { id: 3, eventCode: 'FUT-09', name: 'City Derby: Under-19 Final', venue: 'Central Stadium', category: 'sports', startsAt: iso(3), ticketPrice: 250, totalSeats: 500, availableSeats: 0 },
  { id: 4, eventCode: 'PLAY-33', name: 'The Quiet Hours', venue: 'Rangmanch Theatre', category: 'theatre', startsAt: iso(-1), ticketPrice: 600, totalSeats: 80, availableSeats: 10 },
];
const wait = (value) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), 250));

function getMatchingEvents(filters = {}) {
  const now = Date.now();
  const minPrice = filters.minPrice === '' || filters.minPrice == null ? null : Number(filters.minPrice);
  const maxPrice = filters.maxPrice === '' || filters.maxPrice == null ? null : Number(filters.maxPrice);
  const from = filters.dateFrom ? Date.parse(`${filters.dateFrom}T00:00:00Z`) : null;
  const to = filters.dateTo ? Date.parse(`${filters.dateTo}T23:59:59.999Z`) : null;
  const name = (filters.name ?? '').toLowerCase();
  const venue = (filters.venue ?? '').toLowerCase();

  return events.filter((event) => {
    const startsAt = Date.parse(event.startsAt);
    return startsAt > now
      && (!name || event.name.toLowerCase().includes(name))
      && (!venue || event.venue.toLowerCase().includes(venue))
      && (!filters.category || event.category === filters.category)
      && (from === null || startsAt >= from)
      && (to === null || startsAt <= to)
      && (minPrice === null || event.ticketPrice >= minPrice)
      && (maxPrice === null || event.ticketPrice <= maxPrice);
  });
}

function paginate(rows, options = {}) {
  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(options.limit) || 10));
  const sortFields = { startsAt: 'startsAt', ticketPrice: 'ticketPrice', name: 'name' };
  const sortBy = sortFields[options.sortBy] ?? 'startsAt';
  const direction = options.sortOrder === 'desc' ? -1 : 1;
  const sorted = [...rows].sort((a, b) => {
    const left = sortBy === 'startsAt' ? Date.parse(a[sortBy]) : a[sortBy];
    const right = sortBy === 'startsAt' ? Date.parse(b[sortBy]) : b[sortBy];
    if (left < right) return -direction;
    if (left > right) return direction;
    return a.id - b.id;
  });
  const totalItems = sorted.length;
  return {
    data: sorted.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
  };
}

export const api = {
  async getEvents(options) { return wait(paginate(getMatchingEvents(), options)); },
  async searchEvents(filters) {
    return wait(paginate(getMatchingEvents(filters), filters));
  },
};
