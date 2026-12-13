export async function up(knex) {
    await knex.schema.createTable('bookings', (table) => {
        table.increments('id').primary();
        table.integer('user_id').unsigned().notNullable();
        table.integer('event_id').unsigned().notNullable();
        table.integer('ticket_quantity').unsigned().notNullable();
        table.decimal('unit_price_snapshot', 10, 2).notNullable();
        table.decimal('total_price', 12, 2).notNullable();
        table.enu('status', ['confirmed', 'cancelled']).notNullable().defaultTo('confirmed');
        table.timestamp('booked_at').notNullable().defaultTo(knex.fn.now());
        table.timestamp('cancelled_at').nullable();

        table.foreign('user_id').references('id').inTable('users').onDelete('RESTRICT').onUpdate('CASCADE');
        table.foreign('event_id').references('id').inTable('events').onDelete('RESTRICT').onUpdate('CASCADE');
        table.index(['user_id'], 'idx_bookings_user_id');
        table.index(['event_id', 'status'], 'idx_bookings_event_status');
        table.check('ticket_quantity > 0');
        table.check('unit_price_snapshot >= 0');
        table.check('total_price >= 0');
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('bookings');
}
