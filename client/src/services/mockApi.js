// Development-only adapter. Data lives in memory and is NOT saved to the real database.
const day = 86400000;
const iso = (offset) => new Date(Date.now() + offset * day).toISOString();

let events = [
  { id: 1, eventCode: 'JAZZ-01', name: 'Riverside Jazz Night', venue: 'Lakeview Hall', category: 'concert', startsAt: iso(7), ticketPrice: 799, totalSeats: 120, availableSeats: 42 },
  { id: 2, eventCode: 'DEV-24', name: 'Product Engineering Summit', venue: 'Orange City Centre', category: 'conference', startsAt: iso(14), ticketPrice: 1499, totalSeats: 300, availableSeats: 300 },
  { id: 3, eventCode: 'FUT-09', name: 'City Derby: Under-19 Final', venue: 'Central Stadium', category: 'sports', startsAt: iso(3), ticketPrice: 250, totalSeats: 500, availableSeats: 0 },
  { id: 4, eventCode: 'PLAY-33', name: 'The Quiet Hours', venue: 'Rangmanch Theatre', category: 'theatre', startsAt: iso(-1), ticketPrice: 600, totalSeats: 80, availableSeats: 10 },
];
let bookings = [];
let nextId = 100;
const wait = (value) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), 250));
const fail = (message) => Promise.reject(Object.assign(new Error(message), { status: 400 }));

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
  async register() { return wait({ message: 'Registered (mock)' }); },
  async login(email) {
    const role = email.startsWith('admin') ? 'admin' : 'customer';
    return wait({ token: 'mock-token', user: { id: 1, name: 'Demo user', email, role } });
  },
  async getEvents(options) { return wait(paginate(getMatchingEvents(), options)); },
  async searchEvents(filters) {
    return wait(paginate(getMatchingEvents(filters), filters));
  },
  async createEvent(payload) {
    if (events.some((e) => e.eventCode === payload.eventCode)) return fail('An event with this code already exists.');
    const event = { ...payload, totalSeats: payload.seatsAvailable, id: nextId++, availableSeats: payload.seatsAvailable };
    events = [...events, event];
    return wait(event);
  },
  async updateEvent(id, payload) {
    events = events.map((e) => (e.id === id ? { ...e, ...payload } : e));
    return wait(events.find((e) => e.id === id));
  },
  async deleteEvent(id) { events = events.filter((e) => e.id !== id); return wait({}); },
  async addSeats(id, seats) {
    events = events.map((e) => (e.id === id ? { ...e, totalSeats: e.totalSeats + seats, availableSeats: e.availableSeats + seats } : e));
    const event = events.find((e) => e.id === id);
    return wait({ message: 'Seats added successfully', event: { id, totalSeats: event.totalSeats, availableSeats: event.availableSeats } });
  },
  async bookTickets(id, tickets) {
    const event = events.find((e) => e.id === id);
    if (!Number.isInteger(tickets) || tickets < 1) return fail('Enter a whole number of tickets, at least 1.');
    if (tickets > event.availableSeats) return fail('Not enough seats available.');
    event.availableSeats -= tickets;
    const booking = {
      id: nextId++,
      eventId: id,
      eventName: event.name,
      venue: event.venue,
      startsAt: event.startsAt,
      tickets,
      unitPrice: event.ticketPrice,
      totalPrice: tickets * event.ticketPrice,
      bookedAt: new Date().toISOString(),
      status: 'confirmed',
      canCancel: true,
    };
    bookings = [booking, ...bookings];
    return wait({ message: 'Booking confirmed successfully', booking });
  },
  async getMyBookings() { return wait(bookings); },
  async cancelBooking(id) {
    const booking = bookings.find((b) => b.id === id);
    const event = events.find((e) => e.id === booking.eventId);
    event.availableSeats += booking.tickets;
    booking.status = 'cancelled';
    booking.canCancel = false;
    return wait(booking);
  },
};
