import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'my-bookings-test-secret';
let userA;
let userB;
let event;

function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresIn: '1h' });
}

function myBookings(user = userA, query = {}) {
    return request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${tokenFor(user)}`)
        .query(query);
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

async function createBooking(userId, overrides = {}) {
    const bookedAt = overrides.booked_at ?? new Date(Date.now() - 10_000);
    const [id] = await db('bookings').insert({
        user_id: userId,
        event_id: event.id,
        ticket_quantity: 2,
        unit_price_snapshot: '799.00',
        total_price: '1598.00',
        status: 'confirmed',
        booked_at: bookedAt,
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
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    userA = await createUser('Customer A');
    userB = await createUser('Customer B');
    const [eventId] = await db('events').insert({
        event_code: `MY-BOOKING-${Date.now()}-${Math.random()}`,
        name: 'History Concert',
        venue: 'Pune Arena',
        category: 'concert',
        starts_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        ticket_price: '999.00',
        total_seats: 100,
        available_seats: 96,
    });
    event = await db('events').where({ id: eventId }).first();
});

afterAll(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

describe('GET /api/bookings/me', () => {
    it('returns HTTP 200 for an authenticated user', async () => {
        const response = await myBookings();
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
    });

    it('returns only bookings belonging to the JWT user', async () => {
        await createBooking(userA.id);
        await createBooking(userB.id);

        const response = await myBookings();
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].eventId).toBe(event.id);
    });

    it('does not reveal another user history when userId is supplied in the query', async () => {
        await createBooking(userA.id);
        await createBooking(userB.id);

        const response = await myBookings(userA, { userId: userB.id });
        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
    });

    it('returns an empty array when the authenticated user has no history', async () => {
        await createBooking(userB.id);
        const response = await myBookings(userA);
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
    });

    it('includes confirmed and cancelled bookings', async () => {
        await createBooking(userA.id, { status: 'confirmed' });
        await createBooking(userA.id, {
            status: 'cancelled',
            cancelled_at: new Date(),
            booked_at: new Date(Date.now() - 20_000),
        });

        const response = await myBookings();
        expect(response.status).toBe(200);
        expect(response.body.data.map((booking) => booking.status).sort())
            .toEqual(['cancelled', 'confirmed']);
    });

    it('includes event details and the historical price snapshot', async () => {
        await createBooking(userA.id);
        await db('events').where({ id: event.id }).update({ ticket_price: '1299.00' });

        const response = await myBookings();
        expect(response.status).toBe(200);
        expect(response.body.data[0]).toMatchObject({
            eventId: event.id,
            eventName: 'History Concert',
            venue: 'Pune Arena',
            tickets: 2,
            unitPrice: '799.00',
            totalPrice: '1598.00',
        });
        expect(response.body.data[0].startsAt).toEqual(expect.any(String));
    });

    it('orders bookings newest first', async () => {
        await createBooking(userA.id, { booked_at: new Date(Date.now() - 30_000) });
        await createBooking(userA.id, { booked_at: new Date(Date.now() - 5_000) });

        const response = await myBookings();
        expect(response.status).toBe(200);
        expect(new Date(response.body.data[0].bookedAt).getTime())
            .toBeGreaterThan(new Date(response.body.data[1].bookedAt).getTime());
    });

    it('requires authentication', async () => {
        const response = await request(app).get('/api/bookings/me');
        expect(response.status).toBe(401);
    });
});
