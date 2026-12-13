import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/db/knex.js';
import { createEventModel } from '../../src/models/event.model.js';

const db = getDb();
const events = createEventModel(db);

beforeAll(async () => {
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();
});

afterAll(async () => {
    await db.migrate.rollback();
});

function eventData(overrides = {}) {
    return {
        event_code: `EVT-${Date.now()}-${Math.random()}`,
        name: 'Test Concert',
        venue: 'Main Hall',
        category: 'Music',
        starts_at: new Date(Date.now() + 86400000),
        ticket_price: '49.99',
        total_seats: 100,
        available_seats: 100,
        ...overrides,
    };
}

describe('event model', () => {
    it('creates and finds events by id and code', async () => {
        const created = await events.createEvent(eventData());
        expect(created).not.toBeNull();
        expect(await events.findEventById(created.id)).toEqual(created);
        expect(await events.findEventByCode(created.event_code)).toEqual(created);
    });

    it('rejects duplicate event codes', async () => {
        const data = eventData();
        await events.createEvent(data);
        await expect(events.createEvent(data)).rejects.toBeTruthy();
    });

    it('lists upcoming events and searches with filters and pagination', async () => {
        await events.createEvent(eventData({ name: 'Rock Night', category: 'Music', ticket_price: '40.00' }));
        await events.createEvent(eventData({ name: 'Jazz Night', category: 'Music', ticket_price: '60.00' }));
        await events.createEvent(eventData({ name: 'Old Event', starts_at: new Date(Date.now() - 86400000) }));

        expect((await events.getUpcomingEvents()).length).toBe(2);
        const result = await events.searchEvents(
            { category: 'Music', name: 'Night', minPrice: 45, maxPrice: 70 },
            { page: 1, limit: 1 },
        );
        expect(result.items).toHaveLength(1);
        expect(result.total).toBe(1);
    });

    it('updates and deletes events', async () => {
        const created = await events.createEvent(eventData());
        const updated = await events.updateEvent(created.id, { name: 'Updated Name', available_seats: 80 });
        expect(updated.name).toBe('Updated Name');
        await expect(events.deleteEvent(created.id)).resolves.toBe(1);
    });

    it('conditionally decrements and restores seats', async () => {
        const created = await events.createEvent(eventData({ total_seats: 10, available_seats: 10 }));
        await expect(events.decrementAvailableSeatsIfEnough(created.id, 7)).resolves.toBe(true);
        await expect(events.decrementAvailableSeatsIfEnough(created.id, 5)).resolves.toBe(false);
        await expect(events.restoreAvailableSeats(created.id, 20)).resolves.toBe(false);
        await expect(events.restoreAvailableSeats(created.id, 3)).resolves.toBe(true);
    });
});
