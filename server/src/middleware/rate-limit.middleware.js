import { rateLimit } from 'express-rate-limit';

export function createRateLimiter({ windowMs, limit }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: true,
        legacyHeaders: false,
        handler(_req, res) {
            return res.status(429).json({
                message: 'Too many requests. Please try again later.',
                code: 'RATE_LIMITED',
            });
        },
    });
}

const isTest = process.env.NODE_ENV === 'test';

export const apiRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 10_000 : 300,
});

export const loginRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 10_000 : 10,
});

export const registrationRateLimiter = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: isTest ? 10_000 : 5,
});
