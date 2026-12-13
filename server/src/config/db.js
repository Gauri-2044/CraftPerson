import dotenv from 'dotenv';

dotenv.config({ path: ['.env.local', '.env'] });

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];

function requireVars(env, names) {
    const missing = names.filter((name) => {
        if (name.endsWith('PASSWORD')) return env[name] === undefined;
        return !env[name];
    });
    if (missing.length > 0) {
        throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
    }
}

function connectionFromUrl(url) {
    const parsed = new URL(url);
    return {
        host: parsed.hostname,
        port: Number(parsed.port || 3306),
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password),
        database: parsed.pathname.slice(1),
    };
}

/** Resolves the raw connection settings for one environment. Pure: easy to unit test. */
export function resolveConnection(nodeEnv, env = process.env) {
    if (nodeEnv === 'production') {
        if (env.MYSQL_URL) return connectionFromUrl(env.MYSQL_URL);
        requireVars(env, ['MYSQLHOST', 'MYSQLPORT', 'MYSQLUSER', 'MYSQLPASSWORD', 'MYSQLDATABASE']);
        return {
            host: env.MYSQLHOST,
            port: Number(env.MYSQLPORT),
            user: env.MYSQLUSER,
            password: env.MYSQLPASSWORD,
            database: env.MYSQLDATABASE,
        };
    }

    if (nodeEnv === 'test' && Object.values(['TEST_DB_HOST', 'TEST_DB_PORT', 'TEST_DB_USER', 'TEST_DB_PASSWORD', 'TEST_DB_NAME'])
        .some((name) => env[name])) {
        requireVars(env, ['TEST_DB_HOST', 'TEST_DB_PORT', 'TEST_DB_USER', 'TEST_DB_PASSWORD', 'TEST_DB_NAME']);
        const host = env.TEST_DB_HOST;
        if (!LOCAL_HOSTS.includes(host)) {
            throw new Error(`Refusing to use non-local DB_HOST "${host}" in test.`);
        }
        return {
            host,
            port: Number(env.TEST_DB_PORT),
            user: env.TEST_DB_USER,
            password: env.TEST_DB_PASSWORD,
            database: env.TEST_DB_NAME,
        };
    }

    const dbNameVar = nodeEnv === 'test' ? 'DB_TEST_NAME' : 'DB_NAME';
    requireVars(env, ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', dbNameVar]);

    // Safety: development and test must never touch a remote (e.g. production) database.
    if (!LOCAL_HOSTS.includes(env.DB_HOST)) {
        throw new Error(`Refusing to use non-local DB_HOST "${env.DB_HOST}" in ${nodeEnv}.`);
    }

    return {
        host: env.DB_HOST,
        port: Number(env.DB_PORT),
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env[dbNameVar], // no fallback: test never silently uses the dev database
    };
}

export function buildKnexConfig(nodeEnv = process.env.NODE_ENV ?? 'development', env = process.env) {
    return {
        client: 'mysql2',
        connection: {
            ...resolveConnection(nodeEnv, env),
            charset: 'utf8mb4',
            timezone: 'Z', // dates are read/written as UTC
            allowPublicKeyRetrieval: nodeEnv !== 'production',
        },
        pool: {
            min: 0,
            max: 10,
            afterCreate(connection, done) {
                connection.query("SET time_zone = '+00:00'", (err) => done(err, connection));
            },
        },
        migrations: {
            directory: './src/db/migrations',
            tableName: 'knex_migrations',
        },
    };
}