const { Client } = require('pg');
const fs = require('fs');
require('dotenv').config({ path: '.env.local' });

async function applySchema() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('✅ Connected to PostgreSQL database.');

    const schemaSql = fs.readFileSync('src/lib/supabase/schema.sql', 'utf8');
    
    console.log('⏳ Executing schema...');
    await client.query(schemaSql);
    
    console.log('🎉 Schema applied successfully! All tables created.');
  } catch (error) {
    console.error('❌ Error applying schema:', error);
  } finally {
    await client.end();
  }
}

applySchema();
