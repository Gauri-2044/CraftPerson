import { createEventModel } from '../models/event.model.js';

export class EventServiceError extends Error {
    constructor(message, code, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

function validDate(value) {
    if (!(typeof value === 'string' || value instanceof Date)) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime());
}

function validPrice(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return false;
    }

    return /^\d{1,8}(\.\d{1,2})?$/.test(
        String(value)
    );
}

function validateCreate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new EventServiceError('Event data is required', 'VALIDATION_ERROR', 400);
    }
    for (const field of ['eventCode', 'name', 'venue', 'category']) {
        if (typeof data[field] !== 'string' || !data[field].trim()) {
            throw new EventServiceError(`${field} is required`, 'VALIDATION_ERROR', 400);
        }
    }
    if (!validDate(data.startsAt)) {
        throw new EventServiceError('startsAt must be a valid timestamp', 'VALIDATION_ERROR', 400);
    }
    if (!validPrice(data.ticketPrice)) {
        throw new EventServiceError('ticketPrice must be a non-negative number', 'VALIDATION_ERROR', 400);
    }
    if (!Number.isInteger(data.seatsAvailable) || data.seatsAvailable <= 0) {
        throw new EventServiceError('seatsAvailable must be a positive integer', 'VALIDATION_ERROR', 400);
    }
}

function mapCreateInput(data) {
    return {
        event_code: data.eventCode.trim(),
        name: data.name.trim(),
        venue: data.venue.trim(),
        category: data.category.trim(),
        starts_at: new Date(data.startsAt),
        ticket_price: Number(data.ticketPrice),
        total_seats: data.seatsAvailable,
        available_seats: data.seatsAvailable,
    };
}

function toEventDto(event) {
    return {
        id: event.id,
        eventCode: event.event_code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.starts_at,
        ticketPrice: String(event.ticket_price),
        totalSeats: Number(event.total_seats),
        seatsAvailable: Number(event.available_seats),
    };
}

function duplicateCode(error) {
    return error?.code === 'ER_DUP_ENTRY';
}

function invalidQuery(message) {
    return new EventServiceError(message, 'VALIDATION_ERROR', 400);
}

function parseDateBoundary(value, name) {
    if (typeof value !== 'string') throw invalidQuery(`${name} must be a valid UTC date`);
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const dateTime = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.exec(value);
    const match = dateOnly ?? dateTime;
    if (!match) throw invalidQuery(`${name} must be a valid UTC date`);

    const [year, month, day] = match.slice(1).map(Number);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (utcDate.getUTCFullYear() !== year || utcDate.getUTCMonth() !== month - 1 || utcDate.getUTCDate() !== day) {
        throw invalidQuery(`${name} must be a valid UTC date`);
    }
    return `${match[1]}-${match[2]}-${match[3]}`;
}

function parsePagination(query) {
    const parsePositiveInteger = (value, fallback, name) => {
        if (value === undefined) return fallback;
        if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1) {
            throw invalidQuery(`${name} must be a positive integer`);
        }
        return Number(value);
    };

    const page = parsePositiveInteger(query.page, 1, 'page');
    const requestedLimit = parsePositiveInteger(query.limit, 10, 'limit');
    const limit = Math.min(requestedLimit, 100);
    const sortBy = query.sortBy ?? 'startsAt';
    const sortOrder = query.sortOrder ?? 'asc';
    if (!['startsAt', 'ticketPrice', 'name'].includes(sortBy)) {
        throw invalidQuery('sortBy must be startsAt, ticketPrice, or name');
    }
    if (!['asc', 'desc'].includes(String(sortOrder).toLowerCase())) {
        throw invalidQuery('sortOrder must be asc or desc');
    }

    return { page, limit, sortBy, sortOrder: String(sortOrder).toLowerCase() };
}

function parsePrice(value, name) {
    if (value === undefined) return undefined;
    if (value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
        throw invalidQuery(`${name} must be a non-negative number`);
    }
    return Number(value);
}

function parseEventSearchQuery(query = {}) {
    const pagination = parsePagination(query);
    const filters = {};
    for (const field of ['name', 'venue', 'category']) {
        if (query[field] !== undefined && String(query[field]).trim()) {
            filters[field] = String(query[field]).trim();
        }
    }

    if (query.dateFrom !== undefined) {
        const date = parseDateBoundary(query.dateFrom, 'dateFrom');
        filters.dateFrom = `${date} 00:00:00`;
    }
    if (query.dateTo !== undefined) {
        const date = parseDateBoundary(query.dateTo, 'dateTo');
        const nextDay = new Date(`${date}T00:00:00.000Z`);
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        filters.dateToExclusive = `${nextDay.toISOString().slice(0, 10)} 00:00:00`;
    }
    if (filters.dateFrom && filters.dateToExclusive
        && filters.dateFrom.slice(0, 10) >= filters.dateToExclusive.slice(0, 10)) {
        throw invalidQuery('dateFrom must not be later than dateTo');
    }

    filters.minPrice = parsePrice(query.minPrice, 'minPrice');
    filters.maxPrice = parsePrice(query.maxPrice, 'maxPrice');
    if (filters.minPrice !== undefined && filters.maxPrice !== undefined
        && filters.minPrice > filters.maxPrice) {
        throw invalidQuery('minPrice must not exceed maxPrice');
    }
    filters.upcomingAfter = new Date();
    return { filters, pagination };
}

function toPaginatedDto(result) {
    return {
        data: result.items.map(toEventDto),
        pagination: {
            page: result.page,
            limit: result.limit,
            totalItems: result.total,
            totalPages: Math.ceil(result.total / result.limit),
        },
    };
}

function mapUpdateInput(data) {
    const updates = {};
    const fields = {
        eventCode: 'event_code',
        name: 'name',
        venue: 'venue',
        category: 'category',
        startsAt: 'starts_at',
        ticketPrice: 'ticket_price',
    };

    for (const [inputField, column] of Object.entries(fields)) {
        if (!(inputField in data)) continue;
        const value = data[inputField];
        if (['eventCode', 'name', 'venue', 'category'].includes(inputField)) {
            if (typeof value !== 'string' || !value.trim()) {
                throw new EventServiceError(`${inputField} must be a non-empty string`, 'VALIDATION_ERROR', 400);
            }
            updates[column] = value.trim();
        } else if (inputField === 'startsAt') {
            if (!validDate(value)) {
                throw new EventServiceError('startsAt must be a valid timestamp', 'VALIDATION_ERROR', 400);
            }
            updates[column] = new Date(value);
        } else {
            if (!validPrice(value)) {
                throw new EventServiceError('ticketPrice must be a non-negative number', 'VALIDATION_ERROR', 400);
            }
            updates[column] = Number(value);
        }
    }

    if ('seatsAvailable' in data || 'totalSeats' in data) {
        throw new EventServiceError('Seat inventory cannot be changed through event updates', 'VALIDATION_ERROR', 400);
    }
    if (Object.keys(updates).length === 0) {
        throw new EventServiceError('At least one updatable field is required', 'VALIDATION_ERROR', 400);
    }
    return updates;
}

export function createEventService(db) {
    const events = createEventModel(db);

    return {
        async createEvent(data) {
            validateCreate(data);
            try {
                const event = await events.createEvent(mapCreateInput(data));
                return toEventDto(event);
            } catch (error) {
                if (duplicateCode(error)) {
                    throw new EventServiceError('Event code is already in use', 'DUPLICATE_EVENT_CODE', 409);
                }
                throw error;
            }
        },

        async getUpcomingEvents(query = {}) {
            const pagination = parsePagination(query);
            const result = await events.searchEvents({ upcomingAfter: new Date() }, pagination);
            return toPaginatedDto(result);
        },

        async searchEvents(query = {}) {
            const { filters, pagination } = parseEventSearchQuery(query);
            const result = await events.searchEvents(filters, pagination);
            return toPaginatedDto(result);
        },

        async addSeats(id, quantity) {
            if (!Number.isSafeInteger(id) || id <= 0) {
                throw new EventServiceError('Invalid event id', 'VALIDATION_ERROR', 400);
            }
            if (!Number.isSafeInteger(quantity) || quantity <= 0) {
                throw new EventServiceError('seats must be a positive integer', 'VALIDATION_ERROR', 400);
            }

            return db.transaction(async (trx) => {
                const existing = await events.findEventByIdForUpdate(id, trx);
                if (!existing) throw new EventServiceError('Event not found', 'EVENT_NOT_FOUND', 404);

                const updated = await events.addSeats(id, quantity, trx);
                if (!updated) {
                    throw new EventServiceError('Event capacity limit exceeded', 'INVENTORY_LIMIT', 409);
                }

                return {
                    id: updated.id,
                    totalSeats: Number(updated.total_seats),
                    availableSeats: Number(updated.available_seats),
                };
            });
        },

        async updateEvent(id, data) {
            if (!Number.isInteger(id) || id <= 0) {
                throw new EventServiceError('Invalid event id', 'VALIDATION_ERROR', 400);
            }
            const existing = await events.findEventById(id);
            if (!existing) throw new EventServiceError('Event not found', 'EVENT_NOT_FOUND', 404);

            const updates = mapUpdateInput(data);
            try {
                const updated = await events.updateEvent(id, updates);
                return toEventDto(updated);
            } catch (error) {
                if (duplicateCode(error)) {
                    throw new EventServiceError('Event code is already in use', 'DUPLICATE_EVENT_CODE', 409);
                }
                throw error;
            }
        },

        async deleteEvent(id) {
            if (!Number.isInteger(id) || id <= 0) {
                throw new EventServiceError('Invalid event id', 'VALIDATION_ERROR', 400);
            }
            const existing = await events.findEventById(id);
            if (!existing) throw new EventServiceError('Event not found', 'EVENT_NOT_FOUND', 404);

            const [{ bookingCount }] = await db('bookings')
                .where({ event_id: id })
                .count({ bookingCount: '*' });
            if (Number(bookingCount) > 0) {
                throw new EventServiceError('Event with booking history cannot be deleted', 'BOOKING_HISTORY_EXISTS', 409);
            }

            try {
                await events.deleteEvent(id);
            } catch (error) {
                if (error?.code === 'ER_ROW_IS_REFERENCED_2' || error?.code === 'ER_NO_REFERENCED_ROW_2') {
                    throw new EventServiceError('Event with booking history cannot be deleted', 'BOOKING_HISTORY_EXISTS', 409);
                }
                throw error;
            }
        },
    };
}
