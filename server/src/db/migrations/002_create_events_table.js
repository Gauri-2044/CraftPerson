export async function up(knex) {
    await knex.schema.createTable('events', (table) => {
        table.increments('id').primary();
        table.string('event_code', 191).notNullable();
        table.string('name', 191).notNullable();
        table.string('venue', 191).notNullable();
        table.string('category', 191).notNullable();
        table.timestamp('starts_at').notNullable();
        table.decimal('ticket_price', 10, 2).notNullable();
        table.integer('total_seats').unsigned().notNullable();
        table.integer('available_seats').unsigned().notNullable();
        table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

        table.unique(['event_code'], { indexName: 'idx_events_event_code_unique' });
        table.index(['starts_at'], 'idx_events_starts_at');
        table.index(['category'], 'idx_events_category');
        table.check('ticket_price >= 0');
        table.check('total_seats >= 0');
        table.check('available_seats >= 0');
        table.check('available_seats <= total_seats');
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('events');
}
