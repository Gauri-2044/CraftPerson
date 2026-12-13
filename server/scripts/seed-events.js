import { getDb, closeDb } from '../src/db/knex.js';
import { resolveConnection } from '../src/config/db.js';
import { createEventModel } from '../src/models/event.model.js';

const environment = process.env.NODE_ENV ?? 'development';

if (environment === 'production') {
    throw new Error('Event demo seeding is forbidden in production.');
}
if (environment !== 'development' && environment !== 'test') {
    throw new Error(`Event demo seeding is not allowed in ${environment}.`);
}
if (environment === 'test' && process.env.ALLOW_TEST_SEED !== 'true') {
    throw new Error('Test database seeding requires ALLOW_TEST_SEED=true.');
}

resolveConnection(environment);

function futureDate(daysFromNow, hourUtc) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + daysFromNow);
    date.setUTCHours(hourUtc, 0, 0, 0);
    return date;
}

const demoEvents = [
    { event_code: 'DEMO-EVT-001', name: 'Aurora Symphony Live', venue: 'Pune Open Air Theatre', category: 'concert', days: 14, hour: 18, ticket_price: '1250.00', seats: 1200 },
    { event_code: 'DEMO-EVT-002', name: 'Indie Pulse Festival', venue: 'Mumbai Bay Arena', category: 'concert', days: 21, hour: 17, ticket_price: '2200.00', seats: 3500 },
    { event_code: 'DEMO-EVT-003', name: 'Classical Evenings: Raga', venue: 'Shanmukhananda Hall, Mumbai', category: 'concert', days: 28, hour: 19, ticket_price: '850.00', seats: 900 },
    { event_code: 'DEMO-EVT-004', name: 'FutureTech India Summit', venue: 'Pune International Exhibition Centre', category: 'conference', days: 35, hour: 9, ticket_price: '4999.00', seats: 1800 },
    { event_code: 'DEMO-EVT-005', name: 'Design Forward Conference', venue: 'Bengaluru Convention Centre', category: 'conference', days: 42, hour: 10, ticket_price: '2999.00', seats: 750 },
    { event_code: 'DEMO-EVT-006', name: 'Sustainable Cities Forum', venue: 'Hyderabad Knowledge Hub', category: 'conference', days: 49, hour: 9, ticket_price: '1800.00', seats: 600 },
    { event_code: 'DEMO-EVT-007', name: 'Western Ghats T20 Final', venue: 'Pune Cricket Stadium', category: 'sports', days: 56, hour: 16, ticket_price: '650.00', seats: 24000 },
    { event_code: 'DEMO-EVT-008', name: 'Mumbai United vs Chennai City', venue: 'Mumbai Football Arena', category: 'sports', days: 63, hour: 19, ticket_price: '500.00', seats: 18000 },
    { event_code: 'DEMO-EVT-009', name: 'City Lights Marathon', venue: 'Nashik Riverside Grounds', category: 'sports', days: 70, hour: 6, ticket_price: '350.00', seats: 5000 },
    { event_code: 'DEMO-EVT-010', name: 'The Monsoon Letters', venue: 'Prithvi Theatre, Mumbai', category: 'theatre', days: 77, hour: 19, ticket_price: '900.00', seats: 220 },
    { event_code: 'DEMO-EVT-011', name: 'A Midsummer Night Reimagined', venue: 'Rangashankara, Bengaluru', category: 'theatre', days: 84, hour: 18, ticket_price: '750.00', seats: 300 },
    { event_code: 'DEMO-EVT-012', name: 'The Last Train Home', venue: 'Bal Gandharva Rang Mandir, Pune', category: 'theatre', days: 91, hour: 19, ticket_price: '600.00', seats: 420 },
    { event_code: 'DEMO-EVT-013', name: 'Coastal Sound Sessions', venue: 'Panaji Cultural Grounds', category: 'concert', days: 98, hour: 18, ticket_price: '1400.00', seats: 1600 },
    { event_code: 'DEMO-EVT-014', name: 'AI for Everyone Workshop', venue: 'Ahmedabad Innovation Centre', category: 'conference', days: 105, hour: 10, ticket_price: '1100.00', seats: 450 },
    { event_code: 'DEMO-EVT-015', name: 'Deccan Derby Day', venue: 'Hyderabad Race Course', category: 'sports', days: 112, hour: 15, ticket_price: '950.00', seats: 8000 },
];

const db = getDb();
const events = createEventModel(db);

try {
    const result = await db.transaction(async (trx) => {
        const summary = { inserted: 0, updated: 0, inventoryPreserved: 0 };

        for (const demoEvent of demoEvents) {
            const eventData = {
                event_code: demoEvent.event_code,
                name: demoEvent.name,
                venue: demoEvent.venue,
                category: demoEvent.category,
                starts_at: futureDate(demoEvent.days, demoEvent.hour),
                ticket_price: demoEvent.ticket_price,
                total_seats: demoEvent.seats,
                available_seats: demoEvent.seats,
            };

            const existing = await events.findEventByCode(demoEvent.event_code, trx);
            if (!existing) {
                await events.createEvent(eventData, trx);
                summary.inserted += 1;
                continue;
            }

            const [{ bookingCount }] = await trx('bookings')
                .where({ event_id: existing.id })
                .count({ bookingCount: '*' });
            if (Number(bookingCount) > 0) {
                delete eventData.total_seats;
                delete eventData.available_seats;
                summary.inventoryPreserved += 1;
            }

            await events.updateEvent(existing.id, eventData, trx);
            summary.updated += 1;
        }

        return summary;
    });

    console.log(`Demo event seed complete: ${result.inserted} inserted, ${result.updated} updated, ${result.inventoryPreserved} with booking-protected inventory.`);
} finally {
    await closeDb();
}
