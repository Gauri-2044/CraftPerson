import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();

function roundedUtcDate(value) {
    return new Date(Math.floor(value / 1000) * 1000);
}

let fixtureEvents;

async function insertEvent(event) {
    const [id] = await db('events').insert({
        event_code: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        starts_at: event.startsAt,
        ticket_price: event.ticketPrice.toFixed(2),
        total_seats: 100,
        available_seats: 100,
    });
    return { ...event, id };
}

function search(query = {}) {
    return request(app).get('/api/events/search').query(query);
}

function expectPagination(response, { page, limit, totalItems, totalPages }) {
    expect(response.body.pagination).toEqual({ page, limit, totalItems, totalPages });
}

beforeAll(async () => {
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('events').del();

    const baseTime = Date.now() + 2 * 24 * 60 * 60 * 1000;
    const day = 24 * 60 * 60 * 1000;
    const first = roundedUtcDate(baseTime + day);
    const second = roundedUtcDate(baseTime + 2 * day);
    const third = roundedUtcDate(baseTime + 4 * day);
    const past = roundedUtcDate(Date.now() - day);

    fixtureEvents = [];
    fixtureEvents.push(await insertEvent({
        eventCode: 'SEARCH-TECH-1',
        name: 'Technology Symposium',
        venue: 'Pune Expo Center',
        category: 'technology',
        startsAt: first,
        ticketPrice: 100,
    }));
    fixtureEvents.push(await insertEvent({
        eventCode: 'SEARCH-MUSIC-1',
        name: 'Music Night',
        venue: 'Pune Arena',
        category: 'music',
        startsAt: second,
        ticketPrice: 200,
    }));
    fixtureEvents.push(await insertEvent({
        eventCode: 'SEARCH-TECH-2',
        name: 'Technology Meetup',
        venue: 'Mumbai Convention Hall',
        category: 'technology',
        startsAt: second,
        ticketPrice: 300,
    }));
    fixtureEvents.push(await insertEvent({
        eventCode: 'SEARCH-FOOD-1',
        name: 'Food Expo',
        venue: 'Pune Food Hall',
        category: 'food',
        startsAt: third,
        ticketPrice: 400,
    }));
    fixtureEvents.push(await insertEvent({
        eventCode: 'SEARCH-PAST-1',
        name: 'Technology Retrospective',
        venue: 'Pune Expo Center',
        category: 'technology',
        startsAt: past,
        ticketPrice: 50,
    }));
});

afterAll(async () => {
    await db('bookings').del();
    await db('events').del();
});

describe('GET /api/events/search filters', () => {
    it('searches by partial event name', async () => {
        const response = await search({ name: 'Tech' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-TECH-2']);
    });

    it('searches by partial venue name', async () => {
        const response = await search({ venue: 'Pune' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1', 'SEARCH-FOOD-1']);
    });

    it('filters by exact category', async () => {
        const response = await search({ category: 'technology' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-TECH-2']);
    });

    it('filters by an inclusive date range', async () => {
        const start = fixtureEvents[1].startsAt.toISOString();
        const response = await search({ dateFrom: start, dateTo: start });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-MUSIC-1', 'SEARCH-TECH-2']);
    });

    it('filters by minimum ticket price', async () => {
        const response = await search({ minPrice: 300 });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-2', 'SEARCH-FOOD-1']);
    });

    it('filters by maximum ticket price', async () => {
        const response = await search({ maxPrice: 200 });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1']);
    });

    it('filters by a minimum and maximum ticket price', async () => {
        const response = await search({ minPrice: 200, maxPrice: 300 });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-MUSIC-1', 'SEARCH-TECH-2']);
    });

    it('combines multiple filters', async () => {
        const response = await search({
            name: 'Technology',
            venue: 'Pune',
            category: 'technology',
            minPrice: 100,
            maxPrice: 150,
        });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode)).toEqual(['SEARCH-TECH-1']);
    });

    it('returns an empty array when nothing matches', async () => {
        const response = await search({ name: 'No Such Event' });
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
    });

    it('returns only upcoming events', async () => {
        const response = await search();
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .not.toContain('SEARCH-PAST-1');
    });
});

describe('GET /api/events/search validation', () => {
    it.each([
        ['invalid date format', { dateFrom: 'not-a-date' }],
        ['dateFrom after dateTo', { dateFrom: '2028-04-02', dateTo: '2028-04-01' }],
        ['negative minimum price', { minPrice: -1 }],
        ['negative maximum price', { maxPrice: -1 }],
        ['minimum greater than maximum', { minPrice: 500, maxPrice: 100 }],
        ['invalid page number', { page: 'not-a-number' }],
        ['zero limit', { limit: 0 }],
        ['negative limit', { limit: -1 }],
    ])('returns 400 for %s', async (_label, query) => {
        const response = await search(query);
        expect(response.status).toBe(400);
    });

    it('caps an excessively large limit at the documented maximum', async () => {
        const response = await search({ limit: 10000 });
        expect(response.status).toBe(200);
        expect(response.body.pagination.limit).toBe(100);
    });
});

describe('GET /api/events/search pagination', () => {
    it('returns the first page in the expected order', async () => {
        const response = await search({ page: 1, limit: 2 });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1']);
    });

    it('returns the next page without duplicate records', async () => {
        const firstPage = await search({ page: 1, limit: 2 });
        const secondPage = await search({ page: 2, limit: 2 });
        expect(secondPage.status).toBe(200);
        const firstIds = firstPage.body.data.map((event) => event.id);
        const secondIds = secondPage.body.data.map((event) => event.id);
        expect(secondIds).toHaveLength(2);
        expect(secondIds.some((id) => firstIds.includes(id))).toBe(false);
    });

    it('reports the accurate item and page counts', async () => {
        const response = await search({ page: 1, limit: 2 });
        expectPagination(response, { page: 1, limit: 2, totalItems: 4, totalPages: 2 });
    });

    it('reports zero pages for an empty result set', async () => {
        const response = await search({ name: 'No Such Event', page: 1, limit: 2 });
        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
        expectPagination(response, { page: 1, limit: 2, totalItems: 0, totalPages: 0 });
    });
});

describe('GET /api/events/search sorting', () => {
    it('sorts by startsAt ascending with a stable id tie-breaker', async () => {
        const response = await search({ sortBy: 'startsAt', sortOrder: 'asc' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1', 'SEARCH-TECH-2', 'SEARCH-FOOD-1']);
    });

    it('sorts by startsAt descending', async () => {
        const response = await search({ sortBy: 'startsAt', sortOrder: 'desc' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-FOOD-1', 'SEARCH-MUSIC-1', 'SEARCH-TECH-2', 'SEARCH-TECH-1']);
    });

    it('sorts by ticketPrice ascending', async () => {
        const response = await search({ sortBy: 'ticketPrice', sortOrder: 'asc' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1', 'SEARCH-TECH-2', 'SEARCH-FOOD-1']);
    });

    it('sorts by name', async () => {
        const response = await search({ sortBy: 'name', sortOrder: 'asc' });
        expect(response.status).toBe(200);
        expect(response.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-FOOD-1', 'SEARCH-MUSIC-1', 'SEARCH-TECH-2', 'SEARCH-TECH-1']);
    });

    it('rejects an invalid sort field without executing it as SQL', async () => {
        const response = await search({ sortBy: 'name; DROP TABLE users' });
        expect(response.status).toBe(400);
        expect(await db.schema.hasTable('users')).toBe(true);
    });
});

describe('GET /api/events pagination', () => {
    it('supports browsing upcoming events with page metadata', async () => {
        const firstPage = await request(app).get('/api/events').query({ page: 1, limit: 2 });
        const secondPage = await request(app).get('/api/events').query({ page: 2, limit: 2 });

        expect(firstPage.status).toBe(200);
        expect(firstPage.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-1', 'SEARCH-MUSIC-1']);
        expectPagination(firstPage, { page: 1, limit: 2, totalItems: 4, totalPages: 2 });
        expect(secondPage.body.data.map((event) => event.eventCode))
            .toEqual(['SEARCH-TECH-2', 'SEARCH-FOOD-1']);
        expectPagination(secondPage, { page: 2, limit: 2, totalItems: 4, totalPages: 2 });
    });
});
