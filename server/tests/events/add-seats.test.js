import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'add-seats-test-secret';
let admin;
let customer;
let event;

function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresIn: '1h' });
}

function addSeatsRequest(eventId, user = admin, body = { seats: 50 }) {
    return request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${tokenFor(user)}`)
        .send(body);
}

async function createUser(name, role) {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random()}@example.com`;
    const [id] = await db('users').insert({
        name,
        email,
        password_hash: 'test-hash',
        role,
    });
    return { id, email, role };
}

async function createEvent(overrides = {}) {
    const [id] = await db('events').insert({
        event_code: `ADD-SEATS-${Date.now()}-${Math.random()}`,
        name: 'Capacity Event',
        venue: 'Pune Arena',
        category: 'concert',
        starts_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        ticket_price: '799.00',
        total_seats: 100,
        available_seats: 80,
        ...overrides,
    });
    event = await db('events').where({ id }).first();
    return event;
}

beforeAll(async () => {
    process.env.JWT_SECRET = jwtSecret;
    await db.migrate.latest();
});

beforeEach(async () => {
    await db.raw('DROP TRIGGER IF EXISTS test_reject_add_seats');
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    admin = await createUser('Seat Admin', 'admin');
    customer = await createUser('Seat Customer', 'customer');
    await createEvent();
});

afterAll(async () => {
    await db.raw('DROP TRIGGER IF EXISTS test_reject_add_seats');
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

describe('POST /api/events/:id/add-seats', () => {
    it('allows an admin to atomically increase total and available seats', async () => {
        const response = await addSeatsRequest(event.id);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            message: 'Seats added successfully',
            event: { id: event.id, totalSeats: 150, availableSeats: 130 },
        });
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats)).toBe(150);
        expect(Number(stored.available_seats)).toBe(130);
    });

    it('preserves previously booked seats while adding capacity', async () => {
        const [bookingId] = await db('bookings').insert({
            user_id: customer.id,
            event_id: event.id,
            ticket_quantity: 20,
            unit_price_snapshot: '799.00',
            total_price: '15980.00',
            status: 'confirmed',
        });

        const response = await addSeatsRequest(event.id, admin, { seats: 50 });
        expect(response.status).toBe(200);
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats) - Number(stored.available_seats)).toBe(20);
        expect(await db('bookings').where({ id: bookingId }).first()).toBeDefined();
    });

    it.each([
        ['missing seats', {}],
        ['zero seats', { seats: 0 }],
        ['negative seats', { seats: -1 }],
        ['fractional seats', { seats: 1.5 }],
        ['non-numeric seats', { seats: 'many' }],
    ])('rejects %s without changing inventory', async (_label, body) => {
        const response = await addSeatsRequest(event.id, admin, body);
        expect(response.status).toBe(400);
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats)).toBe(100);
        expect(Number(stored.available_seats)).toBe(80);
    });

    it('returns 404 for a nonexistent event', async () => {
        const response = await addSeatsRequest(999999);
        expect(response.status).toBe(404);
    });

    it('forbids customers from adding seats', async () => {
        const response = await addSeatsRequest(event.id, customer);
        expect(response.status).toBe(403);
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats)).toBe(100);
        expect(Number(stored.available_seats)).toBe(80);
    });

    it('requires authentication', async () => {
        const response = await request(app)
            .post(`/api/events/${event.id}/add-seats`)
            .send({ seats: 10 });
        expect(response.status).toBe(401);
    });

    it('does not modify unrelated event fields from the request', async () => {
        const response = await addSeatsRequest(event.id, admin, {
            seats: 10,
            name: 'Injected Name',
            ticketPrice: 0.01,
            category: 'injected',
        });

        expect(response.status).toBe(200);
        const stored = await db('events').where({ id: event.id }).first();
        expect(stored.name).toBe('Capacity Event');
        expect(String(stored.ticket_price)).toBe('799.00');
        expect(stored.category).toBe('concert');
        expect(Number(stored.total_seats)).toBe(110);
        expect(Number(stored.available_seats)).toBe(90);
    });

    it('leaves inventory unchanged when the database update fails', async () => {
        await db.raw(
            "CREATE TRIGGER test_reject_add_seats BEFORE UPDATE ON events FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'forced add-seats update failure'",
        );
        const response = await addSeatsRequest(event.id);

        expect(response.status).toBe(500);
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats)).toBe(100);
        expect(Number(stored.available_seats)).toBe(80);
    });

    it('does not lose increments from concurrent admin requests', async () => {
        const responses = await Promise.all([
            addSeatsRequest(event.id, admin, { seats: 5 }),
            addSeatsRequest(event.id, admin, { seats: 5 }),
        ]);

        expect(responses.map((response) => response.status)).toEqual([200, 200]);
        const stored = await db('events').where({ id: event.id }).first();
        expect(Number(stored.total_seats)).toBe(110);
        expect(Number(stored.available_seats)).toBe(90);
    });
});
