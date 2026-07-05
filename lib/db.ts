import { Pool, QueryResult, QueryResultRow } from "pg";

// =========================
// DATABASE CONNECTION
// =========================
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "smartfarming",
  user: process.env.DB_USER || "zaky",
  password: process.env.DB_PASSWORD || "zaky12345",

  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// =========================
// TEST CONNECTION
// =========================
pool.on("connect", () => {
  console.log("✅ PostgreSQL Connected");
});

pool.on("error", (err) => {
  console.error("❌ PostgreSQL Pool Error:", err);
});

// =========================
// QUERY FUNCTION
// =========================
export async function queryDB<
  T extends QueryResultRow = QueryResultRow
>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  const start = Date.now();

  try {
    const result = await pool.query<T>(text, params);

    console.log("✅ Query Success", {
      duration: `${Date.now() - start} ms`,
      rows: result.rowCount,
    });

    return result;
  } catch (error) {
    console.error("❌ Query Error:", error);
    throw error;
  }
}

// =========================
// HEALTH CHECK
// =========================
export async function testConnection() {
  try {
    const result = await queryDB(
      "SELECT NOW() as current_time"
    );

    return result.rows[0];
  } catch (error) {
    throw error;
  }
}

// =========================
// CLOSE POOL
// =========================
export async function closeDB() {
  await pool.end();
  console.log("🛑 PostgreSQL Pool Closed");
}

export default pool;