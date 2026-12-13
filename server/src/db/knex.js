import knex from 'knex';
import { buildKnexConfig } from '../config/db.js';

let instance;

/** Created lazily, so importing the Express app never opens a DB connection. */
export function getDb() {
    instance ??= knex(buildKnexConfig());
    return instance;
}

export async function verifyConnection(db = getDb()) {
    try {
        await db.raw('SELECT 1');
    } catch (error) {
        throw new Error(`Database connection failed: ${error.code ?? error.message}`);
    }
}

export async function closeDb() {
    if (instance) {
        await instance.destroy();
        instance = undefined;
    }
}