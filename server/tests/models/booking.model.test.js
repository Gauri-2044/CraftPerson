import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/db/knex.js';
import { createUserModel } from '../../src/models/user.model.js';
import { createEventModel } from '../../src/models/event.model.js';
import { createBookingModel } from '../../src/models/booking.model.js';

const db = getDb();
const users = createUserModel(db);
const events = createEventModel(db);
const bookings = createBookingModel(db);

beforeAll(async () => {
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

afterAll(async () => {
    await db.migrate.rollback();
});

async function fixtures() {
    const user = await users.createUser({
        name: 'Booking User',
        email: `booking-${Date.now()}-${Math.random()}@example.com`,
        password_hash: 'hash',
    });
    const event = await events.createEvent({
        event_code: `BOOK-${Date.now()}-${Math.random()}`,
        name: 'Booking Event',
        venue: 'Arena',
        category: 'Sports',
        starts_at: new Date(Date.now() + 86400000),
        ticket_price: '25.50',
        total_seats: 50,
        available_seats: 50,
    });
    return { user, event };
}

describe('booking model', () => {
    it('creates and finds bookings by id, user and event', async () => {
        const { user, event } = await fixtures();
        const created = await bookings.createBooking({
            user_id: user.id,
            event_id: event.id,
            ticket_quantity: 2,
            unit_price_snapshot: '25.50',
            total_price: '51.00',
        });

        expect(created.status).toBe('confirmed');
        expect(await bookings.findBookingById(created.id)).toEqual(created);
        expect(await bookings.findBookingsByUserId(user.id)).toHaveLength(1);
        expect(await bookings.findBookingsByEventId(event.id)).toHaveLength(1);
    });

    it('preserves the price snapshot', async () => {
        const { user, event } = await fixtures();
        await events.updateEvent(event.id, { ticket_price: '99.99' });
        const created = await bookings.createBooking({
            user_id: user.id,
            event_id: event.id,
            ticket_quantity: 1,
            unit_price_snapshot: '25.50',
            total_price: '25.50',
        });
        expect(String(created.unit_price_snapshot)).toBe('25.50');
    });

    it('cancels a confirmed booking only once', async () => {
        const { user, event } = await fixtures();
        const created = await bookings.createBooking({
            user_id: user.id,
            event_id: event.id,
            ticket_quantity: 1,
            unit_price_snapshot: '25.50',
            total_price: '25.50',
        });
        expect(await bookings.markConfirmedBookingAsCancelled(created.id, new Date())).toBe(true);
        expect(await bookings.markConfirmedBookingAsCancelled(created.id, new Date())).toBe(false);
        expect((await bookings.findBookingById(created.id)).status).toBe('cancelled');
    });

    it('rejects invalid foreign keys', async () => {
        await expect(bookings.createBooking({
            user_id: 999999,
            event_id: 999999,
            ticket_quantity: 1,
            unit_price_snapshot: '25.50',
            total_price: '25.50',
        })).rejects.toBeTruthy();
    });
});
