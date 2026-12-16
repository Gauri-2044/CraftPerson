const BOOKING_COLUMNS = [
    'id', 'user_id', 'event_id', 'ticket_quantity', 'unit_price_snapshot',
    'total_price', 'status', 'booked_at', 'cancelled_at', 'idempotency_key',
    'idempotency_result',
];

export function createBookingModel(db) {
    function query(trx) {
        return trx ?? db;
    }

    return {
        async createBooking(bookingData, trx) {
            const insert = {
                user_id: bookingData.user_id,
                event_id: bookingData.event_id,
                ticket_quantity: bookingData.ticket_quantity,
                unit_price_snapshot: bookingData.unit_price_snapshot,
                total_price: bookingData.total_price,
                status: 'confirmed',
            };
            if (bookingData.booked_at) insert.booked_at = bookingData.booked_at;
            if (bookingData.idempotency_key) insert.idempotency_key = bookingData.idempotency_key;
            const [id] = await query(trx)('bookings').insert(insert);
            return this.findBookingById(id, trx);
        },

        async findBookingByIdempotencyKey(userId, idempotencyKey, trx) {
            return query(trx)('bookings').select(BOOKING_COLUMNS)
                .where({ user_id: userId, idempotency_key: idempotencyKey }).first();
        },

        async setIdempotencyResult(id, result, trx) {
            await query(trx)('bookings').where({ id }).update({
                idempotency_result: JSON.stringify(result),
            });
        },

        async findBookingById(id, trx) {
            return query(trx)('bookings').select(BOOKING_COLUMNS).where({ id }).first();
        },

        async findBookingByIdForUpdate(id, trx) {
            if (!trx) throw new Error('A transaction is required to lock a booking row');
            return trx('bookings').select(BOOKING_COLUMNS).where({ id }).forUpdate().first();
        },

        async findBookingsByUserId(userId, options = {}, trx) {
            const limit = Math.min(Math.max(Number(options.limit ?? 20), 1), 100);
            const offset = Math.max(Number(options.offset ?? 0), 0);
            return query(trx)('bookings').select(BOOKING_COLUMNS).where({ user_id: userId })
                .orderBy('booked_at', 'desc').orderBy('id', 'desc').limit(limit).offset(offset);
        },

        async findBookingHistoryByUserId(userId, trx) {
            return query(trx)('bookings')
                .leftJoin('events', 'bookings.event_id', 'events.id')
                .select(
                    'bookings.id',
                    'bookings.event_id',
                    'events.name as event_name',
                    'events.venue',
                    'events.starts_at',
                    'bookings.ticket_quantity',
                    'bookings.unit_price_snapshot',
                    'bookings.total_price',
                    'bookings.status',
                    'bookings.booked_at',
                    'bookings.cancelled_at',
                )
                .where('bookings.user_id', userId)
                .orderBy('bookings.booked_at', 'desc')
                .orderBy('bookings.id', 'desc');
        },

        async findBookingsByEventId(eventId, options = {}, trx) {
            const limit = Math.min(Math.max(Number(options.limit ?? 20), 1), 100);
            const offset = Math.max(Number(options.offset ?? 0), 0);
            return query(trx)('bookings').select(BOOKING_COLUMNS).where({ event_id: eventId })
                .orderBy('booked_at', 'desc').limit(limit).offset(offset);
        },

        async updateBookingStatus(id, status, trx) {
            if (!['confirmed', 'cancelled'].includes(status)) throw new Error('invalid booking status');
            await query(trx)('bookings').where({ id }).update({ status });
            return this.findBookingById(id, trx);
        },

        async markConfirmedBookingAsCancelled(id, cancelledAt, trx) {
            const affected = await query(trx)('bookings')
                .where({ id, status: 'confirmed' })
                .update({ status: 'cancelled', cancelled_at: cancelledAt });
            return affected === 1;
        },
    };
}
