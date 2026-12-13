import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'cancel-booking-test-secret';
let owner;
let otherUser;
let event;

function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresIn: '1h' });
}

function cancelRequest(bookingId, user = owner, body = {}) {
    return request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${tokenFor(user)}`)
        .send(body);
}

async function createUser(name) {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random()}@example.com`;
    const [id] = await db('users').insert({
        name,
        email,
        password_hash: 'test-hash',
        role: 'customer',
    });
    return { id, email, role: 'customer' };
}

async function createEvent(startsAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)) {
    const [id] = await db('events').insert({
        event_code: `CANCEL-${Date.now()}-${Math.random()}`,
        name: 'Cancellation Event',
        venue: 'Pune Arena',
        category: 'concert',
        starts_at: startsAt,
        ticket_price: '799.00',
        total_seats: 10,
        available_seats: 8,
    });
    event = await db('events').where({ id }).first();
    return event;
}

async function createBooking(userId = owner.id, overrides = {}) {
    const [id] = await db('bookings').insert({
        user_id: userId,
        event_id: event.id,
        ticket_quantity: 2,
        unit_price_snapshot: '799.00',
        total_price: '1598.00',
        status: 'confirmed',
        booked_at: new Date(Date.now() - 10_000),
        cancelled_at: null,
        ...overrides,
    });
    return db('bookings').where({ id }).first();
}

beforeAll(async () => {
    process.env.JWT_SECRET = jwtSecret;
    await db.migrate.latest();
});

beforeEach(async () => {
    await db.raw('DROP TRIGGER IF EXISTS test_reject_booking_update');
    await db.raw('DROP TRIGGER IF EXISTS test_reject_inventory_restore');
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    owner = await createUser('Cancellation Owner');
    otherUser = await createUser('Cancellation Other');
    await createEvent();
});

afterAll(async () => {
    await db.raw('DROP TRIGGER IF EXISTS test_reject_booking_update');
    await db.raw('DROP TRIGGER IF EXISTS test_reject_inventory_restore');
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

describe('POST /api/bookings/:id/cancel', () => {
    it('cancels the owner booking, restores seats once, and preserves its price snapshot', async () => {
        const booking = await createBooking();
        const response = await cancelRequest(booking.id);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            message: 'Booking cancelled successfully',
            booking: {
                id: booking.id,
                status: 'cancelled',
                cancelledAt: expect.any(String),
            },
        });

        const savedBooking = await db('bookings').where({ id: booking.id }).first();
        const savedEvent = await db('events').where({ id: event.id }).first();
        expect(savedBooking.status).toBe('cancelled');
        expect(savedBooking.cancelled_at).not.toBeNull();
        expect(String(savedBooking.unit_price_snapshot)).toBe('799.00');
        expect(String(savedBooking.total_price)).toBe('1598.00');
        expect(Number(savedEvent.available_seats)).toBe(10);
        expect(await db('bookings').where({ id: booking.id }).first()).toBeDefined();
    });

    it('requires authentication', async () => {
        const booking = await createBooking();
        const response = await request(app).post(`/api/bookings/${booking.id}/cancel`);
        expect(response.status).toBe(401);
    });

    it('forbids another user from cancelling the booking, even with a forged userId body', async () => {
        const booking = await createBooking();
        const response = await cancelRequest(booking.id, otherUser, { userId: owner.id });

        expect(response.status).toBe(403);
        expect((await db('bookings').where({ id: booking.id }).first()).status).toBe('confirmed');
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(8);
    });

    it('returns 404 for a nonexistent booking', async () => {
        const response = await cancelRequest(999999);
        expect(response.status).toBe(404);
    });

    it('returns 409 for a booking already cancelled without restoring seats again', async () => {
        const booking = await createBooking(owner.id, {
            status: 'cancelled',
            cancelled_at: new Date(),
        });
        const response = await cancelRequest(booking.id);

        expect(response.status).toBe(409);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(8);
    });

    it.each([
        ['past', new Date(Date.now() - 24 * 60 * 60 * 1000)],
        ['already started', new Date(Date.now() - 1000)],
        ['starting now', db.fn.now()],
    ])('rejects cancellation when the event is %s without changing inventory', async (_label, startsAt) => {
        await db('events').where({ id: event.id }).update({ starts_at: startsAt });
        const booking = await createBooking();

        const response = await cancelRequest(booking.id);
        expect(response.status).toBe(409);
        expect((await db('bookings').where({ id: booking.id }).first()).status).toBe('confirmed');
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(8);
    });

    it('does not restore seats if the booking transition fails in MySQL', async () => {
        const booking = await createBooking();
        await db.raw(
            "CREATE TRIGGER test_reject_booking_update BEFORE UPDATE ON bookings FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'forced transition failure'",
        );

        const response = await cancelRequest(booking.id);
        expect(response.status).toBe(500);
        expect((await db('bookings').where({ id: booking.id }).first()).status).toBe('confirmed');
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(8);
    });

    it('rolls the booking transition back if MySQL inventory restoration fails', async () => {
        const booking = await createBooking();
        await db.raw(
            "CREATE TRIGGER test_reject_inventory_restore BEFORE UPDATE ON events FOR EACH ROW BEGIN IF NEW.available_seats > OLD.available_seats THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'forced inventory restore failure'; END IF; END",
        );

        const response = await cancelRequest(booking.id);
        expect(response.status).toBe(500);
        expect((await db('bookings').where({ id: booking.id }).first()).status).toBe('confirmed');
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(8);
    });

    it('restores seats only once for concurrent cancellation requests', async () => {
        const booking = await createBooking();
        const responses = await Promise.all([
            cancelRequest(booking.id),
            cancelRequest(booking.id),
        ]);

        expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(10);
        expect((await db('bookings').where({ id: booking.id }).first()).status).toBe('cancelled');
    });
});
