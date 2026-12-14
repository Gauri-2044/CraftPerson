import jwt from 'jsonwebtoken';
import { clearAuthCookie } from '../utils/auth-cookie.js';

export function authenticate(req, res, next) {
    const authorization = req.get('authorization');
    const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    const cookieToken = req.cookies?.etb_access_token;
    const token = bearerToken ?? cookieToken;
    if (!token) {
        return res.status(401).json({ message: 'Authentication required', code: 'UNAUTHENTICATED' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
        return res.status(500).json({ message: 'Authentication is not configured', code: 'CONFIGURATION_ERROR' });
    }

    try {
        const claims = jwt.verify(token, secret);
        if (!claims || typeof claims !== 'object' || !claims.sub || !claims.role) {
            if (cookieToken && !bearerToken) clearAuthCookie(res);
            return res.status(401).json({ message: 'Invalid authentication token', code: 'INVALID_TOKEN' });
        }
        req.user = claims;
        return next();
    } catch {
        if (cookieToken && !bearerToken) clearAuthCookie(res);
        return res.status(401).json({ message: 'Invalid authentication token', code: 'INVALID_TOKEN' });
    }
}

export function requireAdmin(req, res, next) {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ message: 'Admin access required', code: 'FORBIDDEN' });
    }
    return next();
}
