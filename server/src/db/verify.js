import { verifyConnection, closeDb } from './knex.js';

try {
    await verifyConnection();
    console.log('Database connection OK');
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await closeDb();
}