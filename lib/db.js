import { Pool } from 'pg';

let pool;

function getPool() {
  if (!pool) {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      throw new Error('DATABASE_URL is not set in environment variables.');
    }

    if (dbUrl.includes('.supabase.co') && !dbUrl.includes('pooler.supabase.com')) {
      console.warn('[Database] WARNING: Detected direct Supabase host (db.*.supabase.co). Supabase direct connections are IPv6-only, which fails on Vercel/serverless with ENOTFOUND. Please use the Supabase Connection Pooler (aws-0-*.pooler.supabase.com) on port 5432 or 6543.');
    }

    const isCloudDb = dbUrl.includes('supabase') || dbUrl.includes('neon') || dbUrl.includes('pooler') || process.env.NODE_ENV === 'production';

    pool = new Pool({
      connectionString: dbUrl,
      ssl: isCloudDb ? { rejectUnauthorized: false } : false,
      max: 10,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

export async function query(text, params) {
  const client = await getPool().connect();
  try {
    const result = await client.query(text, params);
    return result;
  } finally {
    client.release();
  }
}

export async function initDB() {
  // Multi-tenant configuration table (one config per user)
  await query(`
    CREATE TABLE IF NOT EXISTS user_configs (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (user_id, key)
    );
  `);

  // Email logs table scoped by user_id
  await query(`
    CREATE TABLE IF NOT EXISTS email_logs (
      id SERIAL PRIMARY KEY,
      user_id TEXT,
      hr_email TEXT NOT NULL,
      company_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
      error_msg TEXT,
      sent_at TIMESTAMPTZ DEFAULT NOW(),
      session_id TEXT
    );
  `);

  // Ensure user_id column exists if table was previously created without it
  await query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'email_logs' AND column_name = 'user_id'
      ) THEN
        ALTER TABLE email_logs ADD COLUMN user_id TEXT;
      END IF;
    END $$;
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_email_logs_user_id ON email_logs(user_id);
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_email_logs_user_hr ON email_logs(user_id, hr_email);
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_email_logs_status ON email_logs(status);
  `);
}

export async function getConfig(userId, key) {
  const uid = userId || 'default';
  const res = await query(
    'SELECT value FROM user_configs WHERE user_id = $1 AND key = $2',
    [uid, key]
  );
  return res.rows[0]?.value ?? null;
}

export async function setConfig(userId, key, value) {
  const uid = userId || 'default';
  await query(
    `INSERT INTO user_configs (user_id, key, value, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [uid, key, value]
  );
}

export async function getAllConfig(userId) {
  const uid = userId || 'default';
  const res = await query('SELECT key, value FROM user_configs WHERE user_id = $1', [uid]);
  return Object.fromEntries(res.rows.map((r) => [r.key, r.value]));
}

export async function getSentEmails(userId) {
  const uid = userId || 'default';
  const res = await query(
    `SELECT hr_email FROM email_logs WHERE user_id = $1 AND status = 'sent'`,
    [uid]
  );
  return new Set(res.rows.map((r) => r.hr_email));
}

export async function logEmail({ userId, hrEmail, companyName, status, errorMsg, sessionId }) {
  const uid = userId || 'default';
  await query(
    `INSERT INTO email_logs (user_id, hr_email, company_name, status, error_msg, session_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [uid, hrEmail, companyName, status, errorMsg ?? null, sessionId ?? null]
  );
}

export async function getAnalytics(userId, { page = 1, limit = 20, search = '', status = 'all' } = {}) {
  const uid = userId || 'default';

  // Overall summary by status for the user
  const summary = await query(
    `SELECT status, COUNT(*) as count
     FROM email_logs
     WHERE user_id = $1
     GROUP BY status`,
    [uid]
  );

  // Dynamic filter conditions
  const whereClauses = ['user_id = $1'];
  const params = [uid];

  if (status && status !== 'all') {
    params.push(status);
    whereClauses.push(`status = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    whereClauses.push(`(company_name ILIKE $${params.length} OR hr_email ILIKE $${params.length})`);
  }

  const whereSql = whereClauses.join(' AND ');

  // Count total matching records
  const countRes = await query(
    `SELECT COUNT(*) as total FROM email_logs WHERE ${whereSql}`,
    params
  );
  const total = parseInt(countRes.rows[0]?.total || '0', 10);

  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  // Query paginated items
  const queryParams = [...params, safeLimit, offset];
  const itemsRes = await query(
    `SELECT id, company_name, hr_email, status, error_msg, sent_at, session_id
     FROM email_logs
     WHERE ${whereSql}
     ORDER BY sent_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    queryParams
  );

  return {
    summary: summary.rows,
    items: itemsRes.rows,
    recent: itemsRes.rows, // Backward compatibility
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit) || 1,
  };
}

export async function resetSentStatus(userId) {
  const uid = userId || 'default';
  await query(`DELETE FROM email_logs WHERE user_id = $1 AND status = 'sent'`, [uid]);
}


export function sanitizeDbError(err) {
  console.error('[Database Error]:', err);
  const msg = err?.message || '';

  if (msg.includes('ENOTFOUND') && (msg.includes('supabase') || msg.includes('db.'))) {
    return 'Database connection failed: The server cannot reach your Supabase host. Vercel cannot connect to IPv6 direct connections (db.*.supabase.co). Please update DATABASE_URL in Vercel settings to use the Supabase Connection Pooler (pooler.supabase.com).';
  }
  if (msg.includes('ENOTFOUND') || msg.includes('ECONNREFUSED')) {
    return 'Database connection failed: Unable to reach database server. Please check your DATABASE_URL in environment settings.';
  }
  if (msg.includes('password authentication failed')) {
    return 'Database authentication failed: Invalid username or password. Please check your credentials in DATABASE_URL (and ensure special characters like @ in passwords are URL-encoded as %40).';
  }
  if (msg.includes('DATABASE_URL is not set')) {
    return 'Database configuration error: DATABASE_URL environment variable is missing in deployment settings.';
  }
  if (msg.includes('ssl') || msg.includes('certificate')) {
    return 'Database SSL connection error: Could not establish secure SSL connection to database.';
  }

  // In production, mask internal SQL and schema errors to prevent information disclosure
  if (process.env.NODE_ENV === 'production') {
    return 'A database operation failed. Please check server logs or verify your database settings.';
  }

  return msg;
}
