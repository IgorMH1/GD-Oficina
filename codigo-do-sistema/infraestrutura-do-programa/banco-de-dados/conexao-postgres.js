import pg from 'pg';

const { Pool } = pg;

function convertPlaceholders(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function buildQueryRunner(client) {
  return {
    isPostgres: true,
    async get(sql, params = []) {
      const result = await client.query(convertPlaceholders(sql), params);
      return result.rows[0];
    },
    async all(sql, params = []) {
      const result = await client.query(convertPlaceholders(sql), params);
      return result.rows;
    },
    async run(sql, params = []) {
      const result = await client.query(convertPlaceholders(sql), params);
      return {
        changes: result.rowCount || 0,
        rows: result.rows
      };
    }
  };
}

export function createPostgresDatabase(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada para conexão com o Supabase.');
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000
  });

  const runner = buildQueryRunner(pool);

  return {
    ...runner,
    pool,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx = buildQueryRunner(client);
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    }
  };
}