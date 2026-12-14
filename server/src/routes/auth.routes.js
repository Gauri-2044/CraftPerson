import { Router } from 'express';
import { login, logout, register } from '../controllers/auth.controller.js';
import {
    loginRateLimiter,
    registrationRateLimiter,
} from '../middleware/rate-limit.middleware.js';

const router = Router();

router.post('/register', registrationRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.post('/logout', logout);

export default router;
