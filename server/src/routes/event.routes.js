import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth.middleware.js';
import {
    createEvent,
    deleteEvent,
    listUpcomingEvents,
    searchEvents,
    updateEvent,
} from '../controllers/event.controller.js';

const router = Router();

router.get('/search', searchEvents);
router.get('/', listUpcomingEvents);
router.post('/', authenticate, requireAdmin, createEvent);
router.put('/:id', authenticate, requireAdmin, updateEvent);
router.delete('/:id', authenticate, requireAdmin, deleteEvent);

export default router;
