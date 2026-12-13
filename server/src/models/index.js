import { createUserModel } from './user.model.js';
import { createEventModel } from './event.model.js';
import { createBookingModel } from './booking.model.js';

export function createModels(db) {
    return {
        users: createUserModel(db),
        events: createEventModel(db),
        bookings: createBookingModel(db),
    };
}

export { createUserModel, createEventModel, createBookingModel };
