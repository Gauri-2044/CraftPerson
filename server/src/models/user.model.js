const PUBLIC_COLUMNS = ['id', 'name', 'email', 'role', 'created_at', 'updated_at'];
const UPDATE_COLUMNS = new Set(['name', 'email', 'password_hash']);

function pickColumns(row, columns) {
    if (!row) return null;
    return Object.fromEntries(columns.filter((column) => column in row).map((column) => [column, row[column]]));
}

export function createUserModel(db) {
    function query(trx) {
        return trx ?? db;
    }

    return {
        async createUser(userData, trx) {
            const insert = {
                name: userData.name,
                email: userData.email,
                password_hash: userData.password_hash,
                role: 'customer',
            };
            const [id] = await query(trx)('users').insert(insert);
            return this.findUserById(id, trx);
        },

        async findUserById(id, trx) {
            const row = await query(trx)('users').select(PUBLIC_COLUMNS).where({ id }).first();
            return row ? pickColumns(row, PUBLIC_COLUMNS) : null;
        },

        async findUserByEmail(email, trx) {
            const row = await query(trx)('users').select(PUBLIC_COLUMNS).where({ email }).first();
            return row ? pickColumns(row, PUBLIC_COLUMNS) : null;
        },

        async findUserForAuthentication(email, trx) {
            return query(trx)('users')
                .select('id', 'name', 'email', 'role', 'password_hash')
                .where({ email })
                .first();
        },

        async updateUser(id, updateData, trx) {
            const updates = {};
            for (const column of Object.keys(updateData ?? {})) {
                if (UPDATE_COLUMNS.has(column)) updates[column] = updateData[column];
            }
            if (Object.keys(updates).length === 0) return this.findUserById(id, trx);

            updates.updated_at = db.fn.now();
            await query(trx)('users').where({ id }).update(updates);
            return this.findUserById(id, trx);
        },

        async deleteUser(id, trx) {
            return query(trx)('users').where({ id }).delete();
        },
    };
}
