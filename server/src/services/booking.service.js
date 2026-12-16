import { createEventModel } from '../models/event.model.js';
import { createBookingModel } from '../models/booking.model.js';

export class BookingServiceError extends Error {
    constructor(message, code, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

function priceInCents(decimalPrice) {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(decimalPrice));
    if (!match) throw new Error('Database returned an invalid ticket price');
    return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

function formatCents(cents) {
    return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

function bookingDto(booking) {
    return {
        id: booking.id,
        eventId: booking.event_id,
        tickets: booking.ticket_quantity,
        unitPrice: String(booking.unit_price_snapshot),
        totalPrice: String(booking.total_price),
        status: booking.status,
        bookedAt: new Date(booking.booked_at).toISOString(),
    };
}

function bookingHistoryDto(booking) {
    return {
        id: booking.id,
        eventId: booking.event_id,
        eventName: booking.event_name,
        venue: booking.venue,
        startsAt: booking.starts_at ? new Date(booking.starts_at).toISOString() : null,
        tickets: booking.ticket_quantity,
        unitPrice: String(booking.unit_price_snapshot),
        totalPrice: String(booking.total_price),
        status: booking.status,
        bookedAt: new Date(booking.booked_at).toISOString(),
    };
}

export function createBookingService(db) {
    const events = createEventModel(db);
    const bookings = createBookingModel(db);

    return {
        async createBooking(eventId, userId, ticketQuantity, idempotencyKey) {
            if (!Number.isSafeInteger(eventId) || eventId <= 0) {
                throw new BookingServiceError('Invalid event id', 'VALIDATION_ERROR', 400);
            }
            if (!Number.isSafeInteger(userId) || userId <= 0) {
                throw new BookingServiceError('Invalid authenticated user', 'INVALID_IDENTITY', 401);
            }
            if (!Number.isSafeInteger(ticketQuantity) || ticketQuantity <= 0) {
                throw new BookingServiceError('tickets must be a positive integer', 'VALIDATION_ERROR', 400);
            }
            if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()
                || idempotencyKey.trim().length > 255) {
                throw new BookingServiceError('A valid Idempotency-Key header is required', 'INVALID_IDEMPOTENCY_KEY', 400);
            }
            const key = idempotencyKey.trim();

            const getOriginalResult = (booking) => {
                if (booking.event_id !== eventId || booking.ticket_quantity !== ticketQuantity) {
                    throw new BookingServiceError(
                        'Idempotency-Key was already used for a different booking request',
                        'IDEMPOTENCY_KEY_REUSED',
                        409,
                    );
                }
                if (!booking.idempotency_result) {
                    throw new Error('Booking idempotency result is missing');
                }
                return JSON.parse(booking.idempotency_result);
            };

            try {
                return await db.transaction(async (trx) => {
                    const existing = await bookings.findBookingByIdempotencyKey(userId, key, trx);
                    if (existing) return getOriginalResult(existing);

                    const event = await events.findEventByIdForUpdate(eventId, trx);
                    if (!event) throw new BookingServiceError('Event not found', 'EVENT_NOT_FOUND', 404);
                    if (new Date(event.starts_at).getTime() <= Date.now()) {
                        throw new BookingServiceError('Event has already started', 'EVENT_ALREADY_STARTED', 409);
                    }
                    if (Number(event.available_seats) < ticketQuantity) {
                        throw new BookingServiceError('Not enough seats are available', 'INSUFFICIENT_SEATS', 409);
                    }

                    const unitPriceCents = priceInCents(event.ticket_price);
                    const totalPriceCents = unitPriceCents * BigInt(ticketQuantity);
                    if (totalPriceCents > 999999999999n) {
                        throw new BookingServiceError('Booking total exceeds the supported amount', 'TOTAL_PRICE_TOO_LARGE', 400);
                    }

                    const reserved = await events.decrementAvailableSeatsIfEnough(eventId, ticketQuantity, trx);
                    if (!reserved) {
                        throw new BookingServiceError('Not enough seats are available', 'INSUFFICIENT_SEATS', 409);
                    }

                    const booking = await bookings.createBooking({
                        user_id: userId,
                        event_id: eventId,
                        ticket_quantity: ticketQuantity,
                        unit_price_snapshot: formatCents(unitPriceCents),
                        total_price: formatCents(totalPriceCents),
                        idempotency_key: key,
                    }, trx);

                    const result = bookingDto(booking);
                    await bookings.setIdempotencyResult(booking.id, result, trx);
                    return result;
                });
            } catch (error) {
                const existing = await bookings.findBookingByIdempotencyKey(userId, key);
                if (!existing) throw error;
                return getOriginalResult(existing);
            }
        },

        async getBookingsForUser(userId) {
            if (!Number.isSafeInteger(userId) || userId <= 0) {
                throw new BookingServiceError('Invalid authenticated user', 'INVALID_IDENTITY', 401);
            }
            const rows = await bookings.findBookingHistoryByUserId(userId);
            return rows.map(bookingHistoryDto);
        },

        async cancelBooking(bookingId, userId) {
            if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
                throw new BookingServiceError('Invalid booking id', 'VALIDATION_ERROR', 400);
            }
            if (!Number.isSafeInteger(userId) || userId <= 0) {
                throw new BookingServiceError('Invalid authenticated user', 'INVALID_IDENTITY', 401);
            }

            return db.transaction(async (trx) => {
                const candidate = await bookings.findBookingById(bookingId, trx);
                if (!candidate) {
                    throw new BookingServiceError('Booking not found', 'BOOKING_NOT_FOUND', 404);
                }
                if (candidate.user_id !== userId) {
                    throw new BookingServiceError('You cannot cancel another user booking', 'FORBIDDEN', 403);
                }

                const event = await events.findEventByIdForUpdate(candidate.event_id, trx);
                if (!event) {
                    throw new BookingServiceError('Event not found', 'EVENT_NOT_FOUND', 404);
                }
                const booking = await bookings.findBookingByIdForUpdate(bookingId, trx);
                if (!booking) {
                    throw new BookingServiceError('Booking not found', 'BOOKING_NOT_FOUND', 404);
                }
                if (booking.user_id !== userId) {
                    throw new BookingServiceError('You cannot cancel another user booking', 'FORBIDDEN', 403);
                }
                if (booking.status !== 'confirmed') {
                    throw new BookingServiceError('Booking is not confirmed', 'BOOKING_NOT_CONFIRMED', 409);
                }
                if (new Date(event.starts_at).getTime() <= Date.now()) {
                    throw new BookingServiceError('Event has already started', 'EVENT_ALREADY_STARTED', 409);
                }

                const cancelledAt = new Date();
                const transitioned = await bookings.markConfirmedBookingAsCancelled(bookingId, cancelledAt, trx);
                if (!transitioned) {
                    throw new BookingServiceError('Booking is not confirmed', 'BOOKING_NOT_CONFIRMED', 409);
                }

                const restored = await events.restoreAvailableSeats(
                    event.id,
                    Number(booking.ticket_quantity),
                    trx,
                );
                if (!restored) {
                    throw new BookingServiceError('Could not restore event inventory', 'INVENTORY_CONFLICT', 409);
                }

                const updatedBooking = await bookings.findBookingById(bookingId, trx);
                return {
                    id: updatedBooking.id,
                    status: updatedBooking.status,
                    cancelledAt: new Date(updatedBooking.cancelled_at).toISOString(),
                };
            });
        },
    };
}
