import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('health endpoint', () => {
    it('returns OK without starting a database connection', async () => {
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('OK');
    });
});