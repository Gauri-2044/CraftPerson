const EVENT_COLUMNS = [
    'id', 'event_code', 'name', 'venue', 'category', 'starts_at',
    'ticket_price', 'total_seats', 'available_seats', 'created_at', 'updated_at',
];
const UPDATE_COLUMNS = new Set([
    'event_code', 'name', 'venue', 'category', 'starts_at',
    'ticket_price', 'total_seats', 'available_seats',
]);

export function createEventModel(db) {
    function query(trx) {
        return trx ?? db;
    }

    return {
        async createEvent(eventData, trx) {
            const insert = Object.fromEntries(
                EVENT_COLUMNS.filter((column) => column in eventData && !['id', 'created_at', 'updated_at'].includes(column))
                    .map((column) => [column, eventData[column]]),
            );
            const [id] = await query(trx)('events').insert(insert);
            return this.findEventById(id, trx);
        },

        async findEventById(id, trx) {
            return query(trx)('events').select(EVENT_COLUMNS).where({ id }).first();
        },

        async findEventByIdForUpdate(id, trx) {
            if (!trx) throw new Error('A transaction is required to lock an event row');
            return trx('events').select(EVENT_COLUMNS).where({ id }).forUpdate().first();
        },

        async findEventByCode(eventCode, trx) {
            return query(trx)('events').select(EVENT_COLUMNS).where({ event_code: eventCode }).first();
        },

        async getUpcomingEvents(options = {}, trx) {
            const limit = Math.min(Math.max(Number(options.limit ?? 20), 1), 100);
            const offset = Math.max(Number(options.offset ?? 0), 0);
            return query(trx)('events')
                .select(EVENT_COLUMNS)
                .where('starts_at', '>', options.now ?? new Date())
                .orderBy('starts_at', 'asc')
                .orderBy('id', 'asc')
                .limit(limit)
                .offset(offset);
        },

        async searchEvents(filters = {}, pagination = {}, trx) {
            const page = Number(pagination.page ?? 1);
            const limit = Number(pagination.limit ?? 10);
            const offset = (page - 1) * limit;
            const sortColumns = {
                startsAt: 'starts_at',
                ticketPrice: 'ticket_price',
                name: 'name',
            };
            const sortColumn = sortColumns[pagination.sortBy] ?? 'starts_at';
            const sortOrder = pagination.sortOrder === 'desc' ? 'desc' : 'asc';

            const applyFilters = (builder) => {
                if (filters.name) {
                    const pattern = `%${String(filters.name).replace(/[!%_]/g, '!$&').toLowerCase()}%`;
                    builder.whereRaw("LOWER(??) LIKE ? ESCAPE '!'", ['name', pattern]);
                }
                if (filters.venue) {
                    const pattern = `%${String(filters.venue).replace(/[!%_]/g, '!$&').toLowerCase()}%`;
                    builder.whereRaw("LOWER(??) LIKE ? ESCAPE '!'", ['venue', pattern]);
                }
                if (filters.category) builder.where({ category: filters.category });
                builder.where('starts_at', '>', filters.upcomingAfter ?? new Date());
                if (filters.dateFrom) builder.where('starts_at', '>=', filters.dateFrom);
                if (filters.dateToExclusive) builder.where('starts_at', '<', filters.dateToExclusive);
                if (filters.startDate) builder.where('starts_at', '>=', filters.startDate);
                if (filters.endDate) builder.where('starts_at', '<=', filters.endDate);
                if (filters.minPrice !== undefined) builder.where('ticket_price', '>=', filters.minPrice);
                if (filters.maxPrice !== undefined) builder.where('ticket_price', '<=', filters.maxPrice);
                return builder;
            };

            const countQuery = applyFilters(query(trx)('events').count({ total: '*' }));
            const [{ total }] = await countQuery;
            const items = await applyFilters(query(trx)('events').select(EVENT_COLUMNS))
                .orderBy(sortColumn, sortOrder)
                .orderBy('id', 'asc')
                .limit(limit)
                .offset(offset);

            return { items, total: Number(total), page, limit };
        },

        async updateEvent(id, updateData, trx) {
            const updates = {};
            for (const column of Object.keys(updateData ?? {})) {
                if (UPDATE_COLUMNS.has(column)) updates[column] = updateData[column];
            }
            if (Object.keys(updates).length === 0) return this.findEventById(id, trx);

            updates.updated_at = db.fn.now();
            await query(trx)('events').where({ id }).update(updates);
            return this.findEventById(id, trx);
        },

        async deleteEvent(id, trx) {
            return query(trx)('events').where({ id }).delete();
        },

        async addSeats(eventId, quantity, trx) {
            if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('quantity must be a positive integer');
            const maxUnsignedInt = 4294967295;
            const affected = await query(trx)('events')
                .where({ id: eventId })
                .whereRaw('total_seats <= ? AND available_seats <= ?', [
                    maxUnsignedInt - quantity,
                    maxUnsignedInt - quantity,
                ])
                .increment({
                    total_seats: quantity,
                    available_seats: quantity,
                })
                .update({ updated_at: db.fn.now() });
            return affected === 1 ? this.findEventById(eventId, trx) : null;
        },

        async decrementAvailableSeatsIfEnough(eventId, quantity, trx) {
            if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity must be a positive integer');
            const affected = await query(trx)('events')
                .where({ id: eventId })
                .where('available_seats', '>=', quantity)
                .decrement('available_seats', quantity)
                .update({ updated_at: db.fn.now() });
            return affected === 1;
        },

        async restoreAvailableSeats(eventId, quantity, trx) {
            if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity must be a positive integer');
            const affected = await query(trx)('events')
                .where({ id: eventId })
                .whereRaw('available_seats + ? <= total_seats', [quantity])
                .increment('available_seats', quantity)
                .update({ updated_at: db.fn.now() });
            return affected === 1;
        },
    };
}
