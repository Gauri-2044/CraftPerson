import express from "express";
import authRoutes from "./src/routes/auth.routes.js";
import eventRoutes from "./src/routes/event.routes.js";
import bookingRoutes from "./src/routes/booking.routes.js";

const app = express();

const defaultClientOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
app.use((req, res, next) => {
    const configuredOrigins = process.env.CLIENT_ORIGINS;
    const allowedOrigins = configuredOrigins
        ? configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
        : process.env.NODE_ENV === 'production' ? [] : defaultClientOrigins;
    const origin = req.get('origin');

    res.vary('Origin');
    res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (origin && allowedOrigins.includes(origin)) {
        res.set('Access-Control-Allow-Origin', origin);
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
});

// Middleware
app.use(express.json());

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