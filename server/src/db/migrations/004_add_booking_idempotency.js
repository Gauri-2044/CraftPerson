export async function up(knex) {
    await knex.schema.alterTable('bookings', (table) => {
        table.string('idempotency_key', 255).nullable();
        table.text('idempotency_result').nullable();
        table.unique(['user_id', 'idempotency_key'], { indexName: 'uq_bookings_user_idempotency_key' });
    });
}

export async function down(knex) {
    await knex.schema.alterTable('bookings', (table) => {
        table.dropUnique(['user_id', 'idempotency_key'], 'uq_bookings_user_idempotency_key');
        table.dropColumn('idempotency_result');
        table.dropColumn('idempotency_key');
    });
}
