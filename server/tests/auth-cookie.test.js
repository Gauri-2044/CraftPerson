import { describe, expect, it } from 'vitest';
import { authCookieOptions } from '../src/utils/auth-cookie.js';

describe('authentication cookie settings', () => {
    it('uses Secure and SameSite=None in production', () => {
        const previousEnvironment = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        try {
            expect(authCookieOptions()).toEqual({
                httpOnly: true,
                secure: true,
                sameSite: 'none',
                path: '/',
            });
        } finally {
            process.env.NODE_ENV = previousEnvironment;
        }
    });

    it('keeps local development cookies usable over HTTP', () => {
        const previousEnvironment = process.env.NODE_ENV;
        process.env.NODE_ENV = 'development';

        try {
            expect(authCookieOptions()).toEqual({
                httpOnly: true,
                secure: false,
                sameSite: 'lax',
                path: '/',
            });
        } finally {
            process.env.NODE_ENV = previousEnvironment;
        }
    });
});
