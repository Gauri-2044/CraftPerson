import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import {
    cancelBooking,
    createEventBooking,
    listMyBookings,
} from '../controllers/booking.controller.js';

const router = Router();

router.get('/bookings/me', authenticate, listMyBookings);
router.post('/bookings/:id/cancel', authenticate, cancelBooking);
router.post('/events/:id/book', authenticate, createEventBooking);

export default router;
