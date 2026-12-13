export async function up(knex) {
    await knex.schema.createTable('users', (table) => {
        table.increments('id').primary();
        table.string('name', 191).notNullable();
        table.string('email', 191).notNullable();
        table.string('password_hash', 255).notNullable();
        table.enu('role', ['customer', 'admin']).notNullable().defaultTo('customer');
        table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
        table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
        table.unique(['email'], { indexName: 'idx_users_email_unique' });
    });
}

export async function down(knex) {
    await knex.schema.dropTableIfExists('users');
}
