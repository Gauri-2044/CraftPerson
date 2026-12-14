import jwt from 'jsonwebtoken';

export const AUTH_COOKIE = 'etb_access_token';

export function authCookieOptions() {
    const production = process.env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: production,
        sameSite: production ? 'none' : 'lax',
        path: '/',
    };
}

export function setAuthCookie(res, token) {
    const claims = jwt.decode(token);
    const maxAge = typeof claims?.exp === 'number'
        ? Math.max(0, claims.exp * 1000 - Date.now())
        : undefined;

    res.cookie(AUTH_COOKIE, token, { ...authCookieOptions(), maxAge });
}

export function clearAuthCookie(res) {
    res.clearCookie(AUTH_COOKIE, authCookieOptions());
}
