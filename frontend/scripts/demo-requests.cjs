// Operator-only access. Keep contact details out of organization APIs.
const {createClient} = require('@libsql/client');

async function listRequests() {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  if (!url?.startsWith('libsql://') || !authToken) throw Error('Provide Lanai Turso credentials');
  const db = createClient({ url, authToken });
  try {
    const table = await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='demo_requests'");
    if (!table.rows.length) return console.log('No demo requests yet.');
    const tracking=await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='demo_delivery'");
    const {rows}=await db.execute(tracking.rows.length?"SELECT created_at,name,email,organization,units,coalesce(status,'pending') AS delivery FROM demo_requests LEFT JOIN demo_delivery ON request_id=id ORDER BY id DESC":"SELECT * FROM demo_requests ORDER BY id DESC");
    console.table(rows.map(row=>({...row})));
  } finally {
    db.close();
  }
}
listRequests().catch(error=>{console.error(error.message); process.exitCode=1;});