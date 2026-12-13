import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/db/knex.js';
import { createUserModel } from '../../src/models/user.model.js';

const db = getDb();
const users = createUserModel(db);

beforeAll(async () => {
    await db.migrate.latest();
});

beforeEach(async () => {
    await db('bookings').del();
    await db('users').del();
});

afterAll(async () => {
    await db.migrate.rollback();
});

describe('user model', () => {
    it('creates and finds a user safely', async () => {
        const created = await users.createUser({
            name: 'Test User',
            email: `user-${Date.now()}@example.com`,
            password_hash: 'not-a-plain-password',
        });

        expect(created).not.toBeNull();
        expect(created.email).toContain('@');
        expect(created).not.toHaveProperty('password_hash');
        expect(await users.findUserById(created.id)).toEqual(created);
    });

    it('finds by email and rejects duplicate emails', async () => {
        const email = `duplicate-${Date.now()}@example.com`;
        await users.createUser({ name: 'One', email, password_hash: 'hash-one' });

        await expect(users.createUser({ name: 'Two', email, password_hash: 'hash-two' })).rejects.toBeTruthy();
        expect(await users.findUserByEmail(email)).not.toBeNull();
    });

    it('updates allowed fields and deletes a user', async () => {
        const created = await users.createUser({ name: 'Before', email: `update-${Date.now()}@example.com`, password_hash: 'hash' });
        const updated = await users.updateUser(created.id, { name: 'After', role: 'admin' });

        expect(updated.name).toBe('After');
        expect(updated.role).toBe('customer');
        await expect(users.deleteUser(created.id)).resolves.toBe(1);
        expect(await users.findUserById(created.id)).toBeNull();
    });
});
