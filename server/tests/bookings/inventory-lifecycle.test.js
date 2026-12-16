import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'inventory-lifecycle-test-secret';
let admin;
let customer;
let secondCustomer;

function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresIn: '1h' });
}

function withAuth(user) {
    return { Authorization: `Bearer ${tokenFor(user)}` };
}

async function createUser(name, role = 'customer') {
    const email = `${name.toLowerCase()}-${Date.now()}-${Math.random()}@example.com`;
    const [id] = await db('users').insert({
        name,
        email,
        password_hash: 'test-hash',
        role,
    });
    return { id, email, role };
}

async function createEvent(seats = 100) {
    const response = await request(app)
        .post('/api/events')
        .set(withAuth(admin))
        .send({
            eventCode: `LIFECYCLE-${Date.now()}-${Math.random()}`,
            name: 'Inventory Lifecycle Event',
            venue: 'Pune Arena',
            category: 'concert',
            startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
            ticketPrice: 799,
            seatsAvailable: seats,
        });
    expect(response.status).toBe(201);
    return response.body;
}

function bookEvent(eventId, user, tickets) {
    return request(app)
        .post(`/api/events/${eventId}/book`)
        .set(withAuth(user))
        .set('Idempotency-Key', randomUUID())
        .send({ tickets });
}

beforeAll(async () => {
    process.env.JWT_SECRET = jwtSecret;
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
    admin = await createUser('Lifecycle Admin', 'admin');
    customer = await createUser('Lifecycle Customer');
    secondCustomer = await createUser('Lifecycle Second Customer');
});

afterAll(async () => {
    await db('bookings').del();
    await db('events').del();
    await db('users').del();
});

describe('booking inventory lifecycle', () => {
    it('books, lists, cancels and adds capacity while preserving booking history and price', async () => {
        const eventDto = await createEvent(100);
        const eventId = eventDto.id;

        const bookingResponse = await bookEvent(eventId, customer, 2);
        expect(bookingResponse.status).toBe(201);
        const bookingId = bookingResponse.body.booking.id;
        expect(bookingResponse.body.booking).toMatchObject({
            eventId,
            tickets: 2,
            unitPrice: '799.00',
            totalPrice: '1598.00',
            status: 'confirmed',
        });

        let eventRow = await db('events').where({ id: eventId }).first();
        expect(Number(eventRow.total_seats)).toBe(100);
        expect(Number(eventRow.available_seats)).toBe(98);

        const historyResponse = await request(app)
            .get('/api/bookings/me')
            .set(withAuth(customer));
        expect(historyResponse.status).toBe(200);
        expect(historyResponse.body.data).toHaveLength(1);
        expect(historyResponse.body.data[0]).toMatchObject({
            id: bookingId,
            eventId,
            unitPrice: '799.00',
            totalPrice: '1598.00',
            status: 'confirmed',
        });

        const cancelResponse = await request(app)
            .post(`/api/bookings/${bookingId}/cancel`)
            .set(withAuth(customer));
        expect(cancelResponse.status).toBe(200);
        eventRow = await db('events').where({ id: eventId }).first();
        expect(Number(eventRow.available_seats)).toBe(100);

        const addSeatsResponse = await request(app)
            .post(`/api/events/${eventId}/add-seats`)
            .set(withAuth(admin))
            .send({ seats: 50 });
        expect(addSeatsResponse.status).toBe(200);
        expect(addSeatsResponse.body.event).toMatchObject({
            id: eventId,
            totalSeats: 150,
            availableSeats: 150,
        });

        eventRow = await db('events').where({ id: eventId }).first();
        expect(Number(eventRow.total_seats)).toBe(150);
        expect(Number(eventRow.available_seats)).toBe(150);
        const historicalBooking = await db('bookings').where({ id: bookingId }).first();
        expect(historicalBooking).toBeDefined();
        expect(historicalBooking.status).toBe('cancelled');
        expect(String(historicalBooking.unit_price_snapshot)).toBe('799.00');
        expect(String(historicalBooking.total_price)).toBe('1598.00');
    });

    it('rejects insufficient inventory and safely serializes concurrent competing bookings', async () => {
        const eventDto = await createEvent(2);
        const eventId = eventDto.id;

        const insufficient = await bookEvent(eventId, customer, 3);
        expect(insufficient.status).toBe(409);
        expect(await db('bookings').where({ event_id: eventId }).count({ count: '*' }).first())
            .toMatchObject({ count: 0 });

        const responses = await Promise.all([
            bookEvent(eventId, customer, 2),
            bookEvent(eventId, secondCustomer, 2),
        ]);
        expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);

        const eventRow = await db('events').where({ id: eventId }).first();
        const bookings = await db('bookings').where({ event_id: eventId });
        expect(Number(eventRow.total_seats)).toBe(2);
        expect(Number(eventRow.available_seats)).toBe(0);
        expect(bookings).toHaveLength(1);
        expect(bookings[0].ticket_quantity).toBe(2);
    });
});
