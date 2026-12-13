import { describe, it, expect } from 'vitest';
import { resolveConnection } from '../../src/config/db.js';

const baseEnv = {
    DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p',
    DB_NAME: 'dev_db', DB_TEST_NAME: 'test_db',
};

describe('resolveConnection', () => {
    it('uses the dev database in development', () => {
        expect(resolveConnection('development', baseEnv).database).toBe('dev_db');
    });

    it('uses only the test database in test', () => {
        expect(resolveConnection('test', baseEnv).database).toBe('test_db');
    });

    it('never falls back to the dev database when the test one is missing', () => {
        const { DB_TEST_NAME, ...env } = baseEnv;
        expect(() => resolveConnection('test', env)).toThrow(/DB_TEST_NAME/);
    });

    it('uses standard TEST_DB_* variables for the test database', () => {
        const env = {
            ...baseEnv,
            TEST_DB_HOST: '127.0.0.1',
            TEST_DB_PORT: '3306',
            TEST_DB_USER: 'test-user',
            TEST_DB_PASSWORD: 'test-password',
            TEST_DB_NAME: 'standard_test_db',
        };
        expect(resolveConnection('test', env)).toEqual({
            host: '127.0.0.1',
            port: 3306,
            user: 'test-user',
            password: 'test-password',
            database: 'standard_test_db',
        });
    });

    it('lists every missing variable', () => {
        expect(() => resolveConnection('development', {})).toThrow(/DB_HOST.*DB_USER/);
    });

    it('refuses a remote host outside production', () => {
        expect(() => resolveConnection('test', { ...baseEnv, DB_HOST: 'x.railway.app' })).toThrow(/non-local/);
    });

    it('parses MYSQL_URL in production', () => {
        const env = { MYSQL_URL: 'mysql://root:pa%40ss@host.example:3307/railway' };
        expect(resolveConnection('production', env)).toEqual({
            host: 'host.example', port: 3307, user: 'root', password: 'pa@ss', database: 'railway',
        });
    });
});