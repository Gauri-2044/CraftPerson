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
        expect(response.headers['access-control-allow-credentials']).toBe('true');
    });

    it('does not allow an unconfigured origin', async () => {
        const response = await request(app)
            .options('/api/auth/login')
            .set('Origin', 'https://untrusted.example')
            .set('Access-Control-Request-Method', 'POST');

        expect(response.status).toBe(204);
        expect(response.headers).not.toHaveProperty('access-control-allow-origin');
    });

    it('rejects state-changing requests from an unconfigured origin', async () => {
        const response = await request(app)
            .post('/api/auth/logout')
            .set('Origin', 'https://untrusted.example');

        expect(response.status).toBe(403);
        expect(response.body.code).toBe('FORBIDDEN_ORIGIN');
    });
});
