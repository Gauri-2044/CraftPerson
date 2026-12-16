import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'booking-api-test-secret';
let customer;
let otherCustomer;

function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresIn: '1h' });
}

function bookingRequest(eventId, user = customer, body = { tickets: 2 }, idempotencyKey = randomUUID()) {
    return request(app)
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${tokenFor(user)}`)
        .set('Idempotency-Key', idempotencyKey)
        .send(body);
}

async function createEvent(overrides = {}) {
    const data = {
        event_code: `BOOK-API-${Date.now()}-${Math.random()}`,
        name: 'API Booking Event',
        venue: 'Pune Arena',
        category: 'concert',
        starts_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        ticket_price: '799.00',
        total_seats: 10,
        available_seats: 10,
        ...overrides,
    };
    const [id] = await db('events').insert(data);
    return { id, ...data };
}

async function createUser(email) {
    const [id] = await db('users').insert({
        name: 'Booking Customer',
        email,
        password_hash: 'test-hash',
        role: 'customer',
    });
    return { id, email, role: 'customer' };
}

beforeAll(async () => {
    process.env.JWT_SECRET = jwtSecret;
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    customer = await createUser(`customer-${Date.now()}-${Math.random()}@example.com`);
    otherCustomer = await createUser(`other-${Date.now()}-${Math.random()}@example.com`);
});

afterAll(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    await db.raw('DROP TRIGGER IF EXISTS test_reject_booking_insert');
});

describe('POST /api/events/:id/book', () => {
    it('persists a booking and reserves the requested seats at the current price', async () => {
        const event = await createEvent();
        const response = await bookingRequest(event.id);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            message: 'Booking confirmed successfully',
            booking: {
                id: expect.any(Number),
                eventId: event.id,
                tickets: 2,
                unitPrice: '799.00',
                totalPrice: '1598.00',
                status: 'confirmed',
                bookedAt: expect.any(String),
            },
        });
        expect(response.body.booking).not.toHaveProperty('userId');
        expect(response.body.booking).not.toHaveProperty('cancelledAt');

        const stored = await db('bookings').where({ id: response.body.booking.id }).first();
        const updatedEvent = await db('events').where({ id: event.id }).first();
        expect(stored.user_id).toBe(customer.id);
        expect(stored.event_id).toBe(event.id);
        expect(stored.ticket_quantity).toBe(2);
        expect(String(stored.unit_price_snapshot)).toBe('799.00');
        expect(String(stored.total_price)).toBe('1598.00');
        expect(stored.status).toBe('confirmed');
        expect(Number(updatedEvent.available_seats)).toBe(8);
    });

    it('returns the original result and reserves inventory only once when a request is retried', async () => {
        const event = await createEvent();
        const key = randomUUID();
        const firstResponse = await bookingRequest(event.id, customer, { tickets: 2 }, key);
        const retryResponse = await bookingRequest(event.id, customer, { tickets: 2 }, key);

        expect(firstResponse.status).toBe(201);
        const cancelResponse = await request(app)
            .post(`/api/bookings/${firstResponse.body.booking.id}/cancel`)
            .set('Authorization', `Bearer ${tokenFor(customer)}`);
        expect(cancelResponse.status).toBe(200);
        const retryAfterCancellation = await bookingRequest(event.id, customer, { tickets: 2 }, key);

        expect(retryResponse.status).toBe(201);
        expect(retryResponse.body).toEqual(firstResponse.body);
        expect(retryAfterCancellation.body).toEqual(firstResponse.body);
        expect(await db('bookings').where({ user_id: customer.id, idempotency_key: key })).toHaveLength(1);
        expect((await db('bookings').where({ user_id: customer.id, idempotency_key: key }).first()).status)
            .toBe('cancelled');
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(10);
    });

    it('scopes an idempotency key to the authenticated user', async () => {
        const event = await createEvent();
        const key = randomUUID();
        const firstResponse = await bookingRequest(event.id, customer, { tickets: 1 }, key);
        const otherUserResponse = await bookingRequest(event.id, otherCustomer, { tickets: 1 }, key);

        expect(firstResponse.status).toBe(201);
        expect(otherUserResponse.status).toBe(201);
        expect(otherUserResponse.body.booking.id).not.toBe(firstResponse.body.booking.id);
        expect(await db('bookings').where({ idempotency_key: key })).toHaveLength(2);
    });

    it('rejects reusing a key for different request details', async () => {
        const event = await createEvent();
        const key = randomUUID();
        await bookingRequest(event.id, customer, { tickets: 1 }, key);
        const response = await bookingRequest(event.id, customer, { tickets: 2 }, key);

        expect(response.status).toBe(409);
        expect(response.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
        expect(await db('bookings').where({ user_id: customer.id })).toHaveLength(1);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(9);
    });

    it.each([
        ['missing tickets', {}],
        ['zero tickets', { tickets: 0 }],
        ['negative tickets', { tickets: -1 }],
        ['fractional tickets', { tickets: 1.5 }],
        ['non-numeric tickets', { tickets: 'many' }],
    ])('rejects %s without changing booking or inventory', async (_label, body) => {
        const event = await createEvent();
        const response = await bookingRequest(event.id, customer, body);

        expect(response.status).toBe(400);
        expect(await db('bookings').count({ count: '*' }).first()).toMatchObject({ count: 0 });
        const storedEvent = await db('events').where({ id: event.id }).first();
        expect(Number(storedEvent.available_seats)).toBe(10);
    });

    it('returns 409 when requested tickets exceed availability without changing data', async () => {
        const event = await createEvent({ total_seats: 2, available_seats: 2 });
        const response = await bookingRequest(event.id, customer, { tickets: 3 });

        expect(response.status).toBe(409);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(2);
        expect(await db('bookings').count({ count: '*' }).first()).toMatchObject({ count: 0 });
    });

    it('returns 404 for a nonexistent event', async () => {
        const response = await bookingRequest(999999);
        expect(response.status).toBe(404);
    });

    it.each([
        ['past', new Date(Date.now() - 24 * 60 * 60 * 1000)],
        ['already started', new Date(Date.now() - 1000)],
        ['starting now', db.fn.now()],
    ])('rejects an event that is %s', async (_label, startsAt) => {
        const event = await createEvent({ starts_at: startsAt });
        const response = await bookingRequest(event.id);

        expect(response.status).toBe(409);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(10);
        expect(await db('bookings').count({ count: '*' }).first()).toMatchObject({ count: 0 });
    });

    it('requires authentication', async () => {
        const event = await createEvent();
        const response = await request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 });
        expect(response.status).toBe(401);
    });

    it('requires an Idempotency-Key header', async () => {
        const event = await createEvent();
        const response = await request(app)
            .post(`/api/events/${event.id}/book`)
            .set('Authorization', `Bearer ${tokenFor(customer)}`)
            .send({ tickets: 1 });

        expect(response.status).toBe(400);
        expect(response.body.code).toBe('INVALID_IDEMPOTENCY_KEY');
    });

    it('uses the JWT identity and ignores client-supplied identity and prices', async () => {
        const event = await createEvent();
        const response = await bookingRequest(event.id, customer, {
            tickets: 1,
            userId: otherCustomer.id,
            unitPrice: '0.01',
            totalPrice: '0.01',
        });

        expect(response.status).toBe(201);
        const stored = await db('bookings').where({ id: response.body.booking.id }).first();
        expect(stored.user_id).toBe(customer.id);
        expect(String(stored.unit_price_snapshot)).toBe('799.00');
        expect(String(stored.total_price)).toBe('799.00');
    });

    it('rolls inventory back when booking insertion fails in MySQL', async () => {
        const event = await createEvent({ available_seats: 5, total_seats: 5 });
        await db.raw('DROP TRIGGER IF EXISTS test_reject_booking_insert');
        await db.raw(
            "CREATE TRIGGER test_reject_booking_insert BEFORE INSERT ON bookings FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'forced integration-test insert failure'",
        );

        try {
            const response = await bookingRequest(event.id, customer, { tickets: 2 });
            expect(response.status).toBe(500);
            expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(5);
            expect(await db('bookings').count({ count: '*' }).first()).toMatchObject({ count: 0 });
        } finally {
            await db.raw('DROP TRIGGER IF EXISTS test_reject_booking_insert');
        }
    });

    it('does not create a booking when the atomic inventory reservation fails', async () => {
        const event = await createEvent({ total_seats: 1, available_seats: 1 });
        const response = await bookingRequest(event.id, customer, { tickets: 2 });

        expect(response.status).toBe(409);
        expect(await db('bookings').count({ count: '*' }).first()).toMatchObject({ count: 0 });
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(1);
    });

    it('does not oversell when concurrent requests compete for the last seats', async () => {
        const event = await createEvent({ total_seats: 1, available_seats: 1 });
        const responses = await Promise.all([
            bookingRequest(event.id, customer, { tickets: 1 }),
            bookingRequest(event.id, otherCustomer, { tickets: 1 }),
        ]);

        expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
        expect(Number((await db('events').where({ id: event.id }).first()).available_seats)).toBe(0);
        expect(await db('bookings').where({ event_id: event.id }).count({ count: '*' }).first())
            .toMatchObject({ count: 1 });
    });
});
