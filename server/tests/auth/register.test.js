import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../../app.js';
import { getDb } from '../../src/db/knex.js';

const db = getDb();
const jwtSecret = 'auth-integration-test-secret';

beforeAll(async () => {
    process.env.JWT_SECRET = jwtSecret;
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

    it.each([
        ['missing name', { email: 'missing-name@example.com', password: 'SecurePassword123' }],
        ['empty name', { name: '   ', email: 'empty-name@example.com', password: 'SecurePassword123' }],
        ['missing email', { name: 'Gauri', password: 'SecurePassword123' }],
        ['invalid email', { name: 'Gauri', email: 'not-an-email', password: 'SecurePassword123' }],
        ['missing password', { name: 'Gauri', email: 'missing-password@example.com' }],
        ['short password', { name: 'Gauri', email: 'short-password@example.com', password: 'Short1' }],
    ])('rejects $0 without creating a record', async (_label, payload) => {
        const before = await db('users').count({ count: '*' }).first();

        const response = await request(app)
            .post('/api/auth/register')
            .send(payload);

        expect(response.status).toBe(400);
        expect(response.body).toHaveProperty('code', 'VALIDATION_ERROR');

        const after = await db('users').count({ count: '*' }).first();
        expect(Number(after.count)).toBe(Number(before.count));
    });

    it('rejects a duplicate email with 409', async () => {
        const email = `duplicate-${Date.now()}@example.com`;

        await request(app).post('/api/auth/register').send({
            name: 'First User',
            email,
            password: 'SecurePassword123',
        });

        const response = await request(app).post('/api/auth/register').send({
            name: 'Second User',
            email,
            password: 'AnotherPassword123',
        });

        expect(response.status).toBe(409);
        expect(response.body).toHaveProperty('code', 'DUPLICATE_EMAIL');
        const duplicateCount = await db('users').where({ email }).count({ count: '*' }).first();
        expect(Number(duplicateCount.count)).toBe(1);
    });

    it('normalizes email whitespace and letter casing', async () => {
        const email = `normalize-${Date.now()}@example.com`;
        const firstResponse = await request(app).post('/api/auth/register').send({
            name: 'Gauri',
            email: `  ${email.toUpperCase()}  `,
            password: 'SecurePassword123',
        });

        expect(firstResponse.status).toBe(201);
        expect(firstResponse.body.user.email).toBe(email);

        const duplicateResponse = await request(app).post('/api/auth/register').send({
            name: 'Other',
            email,
            password: 'SecurePassword123',
        });

        expect(duplicateResponse.status).toBe(409);
    });

    it('ignores an admin role submitted by public registration', async () => {
        const email = `customer-${Date.now()}@example.com`;

        const response = await request(app).post('/api/auth/register').send({
            name: 'Gauri',
            email,
            password: 'SecurePassword123',
            role: 'admin',
        });

        expect(response.status).toBe(201);
        expect(response.body.user.role).toBe('customer');

        const storedUser = await db('users').where({ email }).first();
        expect(storedUser.role).toBe('customer');
    });
});

describe('POST /api/auth/login', () => {
    it('sets an HttpOnly session cookie and returns safe user data for valid credentials', async () => {
        const credentials = {
            name: 'Login User',
            email: `login-${Date.now()}@example.com`,
            password: 'SecurePassword123',
        };
        await request(app).post('/api/auth/register').send(credentials);

        const response = await request(app)
            .post('/api/auth/login')
            .send({ email: credentials.email.toUpperCase(), password: credentials.password });

        expect(response.status).toBe(200);
        expect(response.body.user).toMatchObject({
            name: credentials.name,
            email: credentials.email,
            role: 'customer',
        });
        expect(response.body).not.toHaveProperty('password_hash');
        expect(response.body.user).not.toHaveProperty('password_hash');
        expect(response.body).not.toHaveProperty('token');
        const cookie = response.headers['set-cookie']?.find((value) => value.startsWith('etb_access_token='));
        expect(cookie).toMatch(/HttpOnly/i);
        expect(cookie).toMatch(/SameSite=Lax/i);
        const token = cookie.match(/etb_access_token=([^;]+)/)?.[1];
        expect(jwt.verify(token, jwtSecret)).toMatchObject({
            sub: response.body.user.id,
            role: 'customer',
            email: credentials.email,
        });
    });

    it('authenticates with the session cookie and clears it on logout', async () => {
        const agent = request.agent(app);
        const credentials = {
            name: 'Cookie User',
            email: `cookie-${Date.now()}@example.com`,
            password: 'SecurePassword123',
        };
        await agent.post('/api/auth/register').send(credentials);
        await agent.post('/api/auth/login').send(credentials).expect(200);

        await agent.get('/api/bookings/me').expect(200);
        await agent.post('/api/auth/logout').expect(403);
        await agent
            .post('/api/auth/logout')
            .set('Origin', 'http://localhost:5173')
            .expect(204);
        await agent.get('/api/bookings/me').expect(401);
    });

    it('returns the same unauthorized response for invalid credentials', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({ email: 'unknown@example.com', password: 'incorrect-password' });

        expect(response.status).toBe(401);
        expect(response.body.code).toBe('INVALID_CREDENTIALS');
    });
});
