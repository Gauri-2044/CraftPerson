import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();

beforeAll(async () => {
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('users').del();
});

afterAll(async () => {
    await db('bookings').del();
    await db('users').del();
});

describe('POST /api/auth/register', () => {
    it('creates a customer with a hashed password', async () => {
        const password = 'SecurePassword123';
        const email = `gauri-${Date.now()}@example.com`;

        const response = await request(app)
            .post('/api/auth/register')
            .send({
                name: 'Gauri',
                email,
                password,
            });

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            id: expect.any(Number),
            name: 'Gauri',
            email,
            role: 'customer',
        });
        expect(response.body).not.toHaveProperty('password');
        expect(response.body).not.toHaveProperty('password_hash');

        const storedUser = await db('users')
            .select('id', 'name', 'email', 'role', 'password_hash')
            .where({ email })
            .first();

        expect(storedUser).not.toBeUndefined();
        expect(storedUser.password_hash).not.toBe(password);
        await expect(bcrypt.compare(password, storedUser.password_hash)).resolves.toBe(true);
    });
});
