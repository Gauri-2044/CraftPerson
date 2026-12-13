import { getDb } from '../db/knex.js';
import { createAuthService } from '../services/auth.service.js';

const authService = createAuthService(getDb());

export async function register(req, res, next) {
    try {
        const user = await authService.register(req.body);

        return res.status(201).json({
            message: 'User registered successfully',
            user,
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                message: error.message,
                code: error.code,
            });
        }
        return next(error);
    }
}

export async function login(req, res, next) {
    try {
        const result = await authService.login(req.body);
        return res.status(200).json(result);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({
                message: error.message,
                code: error.code,
            });
        }
        return next(error);
    }
}
