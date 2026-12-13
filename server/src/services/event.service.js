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
    return value !== undefined && value !== null && value !== ''
        && Number.isFinite(Number(value)) && Number(value) >= 0;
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
        seatsAvailable: Number(event.available_seats),
    };
}

function duplicateCode(error) {
    return error?.code === 'ER_DUP_ENTRY';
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

        async getUpcomingEvents() {
            const rows = await events.getUpcomingEvents({ now: new Date() });
            return rows.map(toEventDto);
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
