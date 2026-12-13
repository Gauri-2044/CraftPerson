import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const JWT_SECRET = 'event-api-red-phase-secret';

let admin;
let customer;

function authHeader(user) {
    const token = jwt.sign(
        { sub: user.id, role: user.role, email: user.email },
        JWT_SECRET,
        { expiresIn: '1h' },
    );
    return { Authorization: `Bearer ${token}` };
}

function validEvent(overrides = {}) {
    return {
        eventCode: `TECH-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        name: 'Technology Conference',
        venue: 'Pune Convention Centre',
        category: 'conference',
        startsAt: new Date('2027-01-18T10:00:00Z'),
        ticketPrice: 799,
        seatsAvailable: 100,
        ...overrides,
    };
}

async function insertEvent(overrides = {}) {
    const data = validEvent(overrides);
    const [id] = await db('events').insert({
        event_code: data.eventCode,
        name: data.name,
        venue: data.venue,
        category: data.category,
        starts_at: data.startsAt,
        ticket_price: data.ticketPrice,
        total_seats: data.seatsAvailable,
        available_seats: data.seatsAvailable,
    });
    return { id, ...data };
}

beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();

    const [adminId] = await db('users').insert({
        name: 'Event Admin',
        email: `admin-${Date.now()}@example.com`,
        password_hash: 'test-hash',
        role: 'admin',
    });
    const [customerId] = await db('users').insert({
        name: 'Event Customer',
        email: `customer-${Date.now()}@example.com`,
        password_hash: 'test-hash',
        role: 'customer',
    });
    admin = await db('users').where({ id: adminId }).first();
    customer = await db('users').where({ id: customerId }).first();
});

afterAll(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

describe('POST /api/events', () => {
    it('allows an admin to create and persist a valid event', async () => {
        const payload = validEvent();
        const response = await request(app)
            .post('/api/events')
            .set(authHeader(admin))
            .send(payload);

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            eventCode: payload.eventCode,
            name: payload.name,
            venue: payload.venue,
            category: payload.category,
            ticketPrice: '799.00',
            seatsAvailable: 100,
        });

        const stored = await db('events').where({ event_code: payload.eventCode }).first();
        expect(stored).toBeDefined();
        expect(Number(stored.total_seats)).toBe(100);
        expect(Number(stored.available_seats)).toBe(100);
    });

    it.each([
        ['missing required fields', {}],
        ['invalid date', validEvent({ startsAt: 'not-a-date' })],
        ['negative ticket price', validEvent({ ticketPrice: -1 })],
        ['zero seats', validEvent({ seatsAvailable: 0 })],
        ['negative seats', validEvent({ seatsAvailable: -1 })],
    ])('rejects %s with 400', async (_label, payload) => {
        const response = await request(app)
            .post('/api/events')
            .set(authHeader(admin))
            .send(payload);
        expect(response.status).toBe(400);
    });

    it('rejects a duplicate event code with 409', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .post('/api/events')
            .set(authHeader(admin))
            .send(validEvent({ eventCode: existing.eventCode }));
        expect(response.status).toBe(409);
    });

    it('returns 403 for a customer', async () => {
        const response = await request(app)
            .post('/api/events')
            .set(authHeader(customer))
            .send(validEvent());
        expect(response.status).toBe(403);
    });

    it('returns 401 for an unauthenticated request', async () => {
        const response = await request(app).post('/api/events').send(validEvent());
        expect(response.status).toBe(401);
    });
});

describe('GET /api/events', () => {
    it('returns only upcoming events in earliest-first order', async () => {
        await insertEvent({
            eventCode: 'GET-LATER',
            name: 'Later Event',
            startsAt: new Date('2028-03-01T10:00:00Z'),
        });
        await insertEvent({
            eventCode: 'GET-EARLIER',
            name: 'Earlier Event',
            startsAt: new Date('2027-02-01T10:00:00Z'),
        });
        await insertEvent({
            eventCode: 'GET-PAST',
            name: 'Past Event',
            startsAt: new Date('2020-01-01T10:00:00Z'),
        });

        const response = await request(app).get('/api/events');
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode)).toEqual(['GET-EARLIER', 'GET-LATER']);
        expect(response.body.data[0]).toMatchObject({
            eventCode: 'GET-EARLIER',
            name: 'Earlier Event',
            venue: 'Pune Convention Centre',
            category: 'conference',
            ticketPrice: '799.00',
            seatsAvailable: 100,
        });
        expect(response.body.pagination).toEqual({ page: 1, limit: 10, totalItems: 2, totalPages: 1 });
    });

    it('excludes an event starting at the current instant', async () => {
        await insertEvent({
            eventCode: 'GET-NOW',
            startsAt: db.fn.now(),
        });
        const response = await request(app).get('/api/events');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            data: [],
            pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
        });
    });

    it('returns an empty array when no upcoming events exist', async () => {
        const response = await request(app).get('/api/events');
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            data: [],
            pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
        });
    });
});

describe('PUT /api/events/:id', () => {
    it('allows an admin to update an event', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .put(`/api/events/${existing.id}`)
            .set(authHeader(admin))
            .send({ name: 'Updated Conference', ticketPrice: 900 });

        expect(response.status).toBe(200);
        expect(response.body.name).toBe('Updated Conference');
        expect(response.body.ticketPrice).toBe('900.00');
        expect(response.body.seatsAvailable).toBe(100);
    });

    it('does not allow normal updates to change seat inventory', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .put(`/api/events/${existing.id}`)
            .set(authHeader(admin))
            .send({ seatsAvailable: 80 });

        expect(response.status).toBe(400);
        const stored = await db('events').where({ id: existing.id }).first();
        expect(Number(stored.available_seats)).toBe(100);
    });

    it('returns 404 for a nonexistent event', async () => {
        const response = await request(app)
            .put('/api/events/999999')
            .set(authHeader(admin))
            .send({ name: 'Missing' });
        expect(response.status).toBe(404);
    });

    it('returns 409 for a duplicate event code', async () => {
        const first = await insertEvent({ eventCode: 'PUT-FIRST' });
        const second = await insertEvent({ eventCode: 'PUT-SECOND' });
        const response = await request(app)
            .put(`/api/events/${second.id}`)
            .set(authHeader(admin))
            .send({ eventCode: first.eventCode });
        expect(response.status).toBe(409);
    });

    it('rejects invalid update data with 400', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .put(`/api/events/${existing.id}`)
            .set(authHeader(admin))
            .send({ ticketPrice: -10, seatsAvailable: -2, startsAt: 'invalid' });
        expect(response.status).toBe(400);
    });

    it('returns 403 for a customer', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .put(`/api/events/${existing.id}`)
            .set(authHeader(customer))
            .send({ name: 'Forbidden Update' });
        expect(response.status).toBe(403);
    });

    it('returns 401 for an unauthenticated request', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .put(`/api/events/${existing.id}`)
            .send({ name: 'Forbidden Update' });
        expect(response.status).toBe(401);
    });

    it('updates only the selected event', async () => {
        const first = await insertEvent({ eventCode: 'ISOLATE-FIRST' });
        const second = await insertEvent({ eventCode: 'ISOLATE-SECOND', name: 'Original Second' });
        await request(app)
            .put(`/api/events/${first.id}`)
            .set(authHeader(admin))
            .send({ name: 'Changed First' });

        const secondStored = await db('events').where({ id: second.id }).first();
        expect(secondStored.name).toBe('Original Second');
    });
});

describe('DELETE /api/events/:id', () => {
    it('allows an admin to delete an event without booking history', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .delete(`/api/events/${existing.id}`)
            .set(authHeader(admin));
        expect(response.status).toBe(204);
        expect(await db('events').where({ id: existing.id }).first()).toBeUndefined();
    });

    it('returns 404 for a nonexistent event', async () => {
        const response = await request(app)
            .delete('/api/events/999999')
            .set(authHeader(admin));
        expect(response.status).toBe(404);
    });

    it('returns 403 for a customer', async () => {
        const existing = await insertEvent();
        const response = await request(app)
            .delete(`/api/events/${existing.id}`)
            .set(authHeader(customer));
        expect(response.status).toBe(403);
        expect(await db('events').where({ id: existing.id }).first()).toBeDefined();
    });

    it('returns 401 for an unauthenticated request', async () => {
        const existing = await insertEvent();
        const response = await request(app).delete(`/api/events/${existing.id}`);
        expect(response.status).toBe(401);
        expect(await db('events').where({ id: existing.id }).first()).toBeDefined();
    });

    it('returns 409 and preserves event and booking records with booking history', async () => {
        const existing = await insertEvent();
        const [bookingId] = await db('bookings').insert({
            user_id: customer.id,
            event_id: existing.id,
            ticket_quantity: 1,
            unit_price_snapshot: '799.00',
            total_price: '799.00',
            status: 'confirmed',
        });

        const response = await request(app)
            .delete(`/api/events/${existing.id}`)
            .set(authHeader(admin));

        expect(response.status).toBe(409);
        expect(await db('events').where({ id: existing.id }).first()).toBeDefined();
        expect(await db('bookings').where({ id: bookingId }).first()).toBeDefined();
    });
});
