import { getDb } from '../db/knex.js';
import { createBookingService } from '../services/booking.service.js';

const bookingService = createBookingService(getDb());

function sendError(error, res, next) {
    if (error.status) {
        return res.status(error.status).json({
            message: error.message,
            code: error.code,
        });
    }
    return next(error);
}

export async function createEventBooking(req, res, next) {
    try {
        const booking = await bookingService.createBooking(
            Number(req.params.id),
            Number(req.user.sub),
            req.body?.tickets,
            req.get('Idempotency-Key'),
        );
        return res.status(201).json({
            message: 'Booking confirmed successfully',
            booking,
        });
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function listMyBookings(req, res, next) {
    try {
        const bookings = await bookingService.getBookingsForUser(Number(req.user.sub));
        return res.status(200).json({ data: bookings });
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function cancelBooking(req, res, next) {
    try {
        const booking = await bookingService.cancelBooking(
            Number(req.params.id),
            Number(req.user.sub),
        );
        return res.status(200).json({
            message: 'Booking cancelled successfully',
            booking,
        });
    } catch (error) {
        return sendError(error, res, next);
    }
}
