import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createUserModel } from '../models/user.model.js';

export class AuthServiceError extends Error {
    constructor(message, code, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

export class RegistrationError extends AuthServiceError {}

export function createAuthService(db) {
    const users = createUserModel(db);

    return {
        async register({ name, email, password }) {
            const normalizedName = typeof name === 'string' ? name.trim() : '';
            const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

            if (!normalizedName) {
                throw new AuthServiceError('Name is required', 'VALIDATION_ERROR', 400);
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
                throw new AuthServiceError('A valid email is required', 'VALIDATION_ERROR', 400);
            }
            if (typeof password !== 'string' || password.length < 8) {
                throw new AuthServiceError('Password must be at least 8 characters', 'VALIDATION_ERROR', 400);
            }

            const existingUser = await users.findUserByEmail(normalizedEmail);
            if (existingUser) {
                throw new AuthServiceError('Email is already registered', 'DUPLICATE_EMAIL', 409);
            }

            const password_hash = await bcrypt.hash(password, 12);

            try {
                return await users.createUser({
                    name: normalizedName,
                    email: normalizedEmail,
                    password_hash,
                });
            } catch (error) {
                if (error?.code === 'ER_DUP_ENTRY') {
                    throw new AuthServiceError('Email is already registered', 'DUPLICATE_EMAIL', 409);
                }
                throw error;
            }
        },

        async login({ email, password } = {}) {
            const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
            if (!normalizedEmail || typeof password !== 'string' || !password) {
                throw new AuthServiceError('Email and password are required', 'VALIDATION_ERROR', 400);
            }

            const user = await users.findUserForAuthentication(normalizedEmail);
            if (!user || !(await bcrypt.compare(password, user.password_hash))) {
                throw new AuthServiceError('Invalid email or password', 'INVALID_CREDENTIALS', 401);
            }

            const secret = process.env.JWT_SECRET;
            if (!secret) {
                throw new Error('JWT_SECRET is required to issue authentication tokens');
            }

            const token = jwt.sign(
                { sub: user.id, email: user.email, role: user.role },
                secret,
                { expiresIn: process.env.JWT_EXPIRES_IN ?? '1h' },
            );

            return {
                token,
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                },
            };
        },
    };
}
