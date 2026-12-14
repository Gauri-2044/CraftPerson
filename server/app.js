import express from "express";
import cookieParser from "cookie-parser";
import authRoutes from "./src/routes/auth.routes.js";
import eventRoutes from "./src/routes/event.routes.js";
import bookingRoutes from "./src/routes/booking.routes.js";
import { apiRateLimiter } from "./src/middleware/rate-limit.middleware.js";

const app = express();

const trustProxyHops = process.env.TRUST_PROXY_HOPS;
if (trustProxyHops !== undefined) {
    const parsedHops = Number(trustProxyHops);
    if (!Number.isInteger(parsedHops) || parsedHops < 0) {
        throw new Error('TRUST_PROXY_HOPS must be a non-negative integer');
    }
    app.set('trust proxy', parsedHops);
}

const defaultClientOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
function getAllowedOrigins() {
    const configuredOrigins = process.env.CLIENT_ORIGINS;
    return configuredOrigins
        ? configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
        : process.env.NODE_ENV === 'production' ? [] : defaultClientOrigins;
}

app.use((req, res, next) => {
    const allowedOrigins = getAllowedOrigins();
    const origin = req.get('origin');

    res.vary('Origin');
    res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (origin && allowedOrigins.includes(origin)) {
        res.set('Access-Control-Allow-Origin', origin);
        res.set('Access-Control-Allow-Credentials', 'true');
    } else if (origin && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        return res.status(403).json({
            message: 'Request origin is not allowed',
            code: 'FORBIDDEN_ORIGIN',
        });
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
});

// Middleware
app.use(cookieParser());
app.use(express.json());
app.use((req, res, next) => {
    const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (isStateChanging && req.cookies?.etb_access_token && !req.get('origin')) {
        return res.status(403).json({
            message: 'An Origin header is required for cookie-authenticated requests',
            code: 'ORIGIN_REQUIRED',
        });
    }
    return next();
});
app.use(apiRateLimiter);

// Health Check Route
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Event Ticket Booking API is running"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/events", eventRoutes);
app.use("/api", bookingRoutes);

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error(error);
    return res.status(500).json({
        message: "Internal server error",
        code: "INTERNAL_ERROR",
    });
});

export default app;