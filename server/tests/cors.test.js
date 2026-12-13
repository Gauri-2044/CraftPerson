import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('CORS', () => {
    it('allows the configured local Vite origin for preflight requests', async () => {
        const response = await request(app)
            .options('/api/auth/login')
            .set('Origin', 'http://localhost:5173')
            .set('Access-Control-Request-Method', 'POST')
            .set('Access-Control-Request-Headers', 'authorization,content-type');

        expect(response.status).toBe(204);
        expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
        expect(response.headers['access-control-allow-headers']).toContain('Authorization');
    });

    it('does not allow an unconfigured origin', async () => {
        const response = await request(app)
            .options('/api/auth/login')
            .set('Origin', 'https://untrusted.example')
            .set('Access-Control-Request-Method', 'POST');

        expect(response.status).toBe(204);
        expect(response.headers).not.toHaveProperty('access-control-allow-origin');
    });
});
