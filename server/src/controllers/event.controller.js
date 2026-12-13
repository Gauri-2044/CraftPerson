import { getDb } from '../db/knex.js';
import { createEventService } from '../services/event.service.js';

const eventService = createEventService(getDb());

function sendError(error, res, next) {
    if (error.status) {
        return res.status(error.status).json({
            message: error.message,
            code: error.code,
        });
    }
    return next(error);
}

export async function createEvent(req, res, next) {
    try {
        const event = await eventService.createEvent(req.body);
        return res.status(201).json(event);
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function addEventSeats(req, res, next) {
    try {
        const event = await eventService.addSeats(
            Number(req.params.id),
            req.body?.seats,
        );
        return res.status(200).json({
            message: 'Seats added successfully',
            event,
        });
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function listUpcomingEvents(req, res, next) {
    try {
        const result = await eventService.getUpcomingEvents(req.query);
        return res.status(200).json(result);
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function searchEvents(req, res, next) {
    try {
        const result = await eventService.searchEvents(req.query);
        return res.status(200).json(result);
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function updateEvent(req, res, next) {
    try {
        const event = await eventService.updateEvent(Number(req.params.id), req.body);
        return res.status(200).json(event);
    } catch (error) {
        return sendError(error, res, next);
    }
}

export async function deleteEvent(req, res, next) {
    try {
        await eventService.deleteEvent(Number(req.params.id));
        return res.status(204).end();
    } catch (error) {
        return sendError(error, res, next);
    }
}
