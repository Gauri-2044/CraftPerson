import { api as sampleEventsApi } from './mockApi.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api';
const USE_MOCK_EVENTS = import.meta.env.VITE_USE_MOCK_DATA === 'true';
const TOKEN_KEY = 'etb_token';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler) => { onUnauthorized = handler; };

async function request(path, { method = 'GET', body, auth = true, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = tokenStore.get();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && auth && token) onUnauthorized();
    throw new ApiError(data?.message ?? data?.error ?? `Request failed (${response.status})`, response.status, data?.code);
  }
  return data;
}

/* ---- Response mapping: the only place that knows the backend's field names. ---- */
const pick = (obj, ...keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined);
const unwrapList = (data, ...keys) => (Array.isArray(data) ? data : keys.map((k) => data?.[k]).find(Array.isArray) ?? []);

const mapEvent = (e) => ({
  id: e.id,
  eventCode: pick(e, 'eventCode', 'event_code'),
  name: e.name,
  venue: e.venue,
  category: e.category,
  startsAt: pick(e, 'startsAt', 'starts_at', 'date'),
  ticketPrice: Number(pick(e, 'ticketPrice', 'ticket_price', 'price')),
  availableSeats: Number(pick(e, 'availableSeats', 'available_seats', 'seatsAvailable')),
  totalSeats: Number(pick(e, 'totalSeats', 'total_seats') ?? 0),
});

const mapBooking = (b) => {
  const event = b.event ?? {};
  const startsAt = pick(b, 'startsAt', 'eventStartsAt', 'event_starts_at') ?? pick(event, 'startsAt', 'starts_at');
  const status = b.status;
  return {
    id: b.id,
    eventId: pick(b, 'eventId', 'event_id'),
    eventName: pick(b, 'eventName', 'event_name') ?? event.name ?? 'Event',
    venue: b.venue ?? event.venue ?? '',
    startsAt,
    tickets: Number(pick(b, 'tickets', 'ticketQuantity', 'ticket_quantity')),
    unitPrice: Number(pick(b, 'unitPrice', 'unit_price')),
    totalPrice: Number(pick(b, 'totalPrice', 'total_price')),
    bookedAt: pick(b, 'bookedAt', 'booked_at'),
    status,
    // UI hint only: the backend decides whether a cancellation is really allowed.
    canCancel: pick(b, 'canCancel') ?? (status === 'confirmed' && (!startsAt || new Date(startsAt) > new Date())),
  };
};

const toCreateEventPayload = (f) => ({
  eventCode: f.eventCode, name: f.name, venue: f.venue, category: f.category,
  startsAt: new Date(f.startsAt).toISOString(), ticketPrice: Number(f.ticketPrice), seatsAvailable: Number(f.totalSeats),
});

const toUpdateEventPayload = (f) => ({
  eventCode: f.eventCode, name: f.name, venue: f.venue, category: f.category,
  startsAt: new Date(f.startsAt).toISOString(), ticketPrice: Number(f.ticketPrice),
});

const mapPaginatedEvents = (result) => {
  const events = unwrapList(result, 'events', 'data').map(mapEvent);
  const pagination = result?.pagination ?? {};
  return {
    data: events,
    pagination: {
      page: Number(pagination.page ?? 1),
      limit: Number(pagination.limit ?? events.length),
      totalItems: Number(pagination.totalItems ?? events.length),
      totalPages: Number(pagination.totalPages ?? (events.length ? 1 : 0)),
    },
  };
};

const makeEventParams = (options = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (key !== 'signal' && value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  return params;
};

const realApi = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  getEvents: async ({ page = 1, limit = 10, sortBy = 'startsAt', sortOrder = 'asc', signal } = {}) => {
    const params = makeEventParams({ page, limit, sortBy, sortOrder });
    return mapPaginatedEvents(await request(`/events?${params}`, { signal }));
  },
  searchEvents: async (filters = {}) => {
    const { signal, ...query } = filters;
    const params = makeEventParams(query);
    return mapPaginatedEvents(await request(`/events/search?${params}`, { signal }));
  },
  createEvent: async (form) => mapEvent(await request('/events', { method: 'POST', body: toCreateEventPayload(form) })),
  updateEvent: async (id, form) => mapEvent(await request(`/events/${id}`, { method: 'PUT', body: toUpdateEventPayload(form) })),
  deleteEvent: (id) => request(`/events/${id}`, { method: 'DELETE' }),
  addSeats: (id, seats) => request(`/events/${id}/add-seats`, { method: 'POST', body: { seats } }),
  bookTickets: async (id, tickets) => {
    const result = await request(`/events/${id}/book`, { method: 'POST', body: { tickets } });
    return { ...result, booking: mapBooking(result.booking) };
  },
  getMyBookings: async () => unwrapList(await request('/bookings/me'), 'bookings', 'data').map(mapBooking),
  cancelBooking: (id) => request(`/bookings/${id}/cancel`, { method: 'POST' }),
};

export const api = realApi;
export const mockEventApi = sampleEventsApi;
export const isMockEventMode = USE_MOCK_EVENTS;
