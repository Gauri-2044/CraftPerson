import bcrypt from 'bcryptjs';
import { createUserModel } from '../models/user.model.js';

export class RegistrationError extends Error {
    constructor(message, code, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

export function createAuthService(db) {
    const users = createUserModel(db);

    return {
        async register({ name, email, password }) {
            const normalizedName = typeof name === 'string' ? name.trim() : '';
            const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

            if (!normalizedName) {
                throw new RegistrationError('Name is required', 'VALIDATION_ERROR', 400);
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
                throw new RegistrationError('A valid email is required', 'VALIDATION_ERROR', 400);
            }
            if (typeof password !== 'string' || password.length < 8) {
                throw new RegistrationError('Password must be at least 8 characters', 'VALIDATION_ERROR', 400);
            }

            const existingUser = await users.findUserByEmail(normalizedEmail);
            if (existingUser) {
                throw new RegistrationError('Email is already registered', 'DUPLICATE_EMAIL', 409);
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
                    throw new RegistrationError('Email is already registered', 'DUPLICATE_EMAIL', 409);
                }
                throw error;
            }
        },
    };
}
