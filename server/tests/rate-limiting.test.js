import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/middleware/rate-limit.middleware.js';

describe('rate limiting', () => {
    it('returns a consistent 429 response when the request limit is exceeded', async () => {
        const app = express();
        app.use(createRateLimiter({ windowMs: 60_000, limit: 2 }));
        app.get('/limited', (_req, res) => res.sendStatus(200));

        await request(app).get('/limited').expect(200);
        await request(app).get('/limited').expect(200);

        const response = await request(app).get('/limited').expect(429);
        expect(response.body).toEqual({
            message: 'Too many requests. Please try again later.',
            code: 'RATE_LIMITED',
        });
        expect(response.headers).toHaveProperty('ratelimit-limit', '2');
    });
});
