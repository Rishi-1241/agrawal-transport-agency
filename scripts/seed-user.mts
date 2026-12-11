// Creates / updates the login user in the DB from USER_ID and PASSWORD in .env.local (password stored as a scrypt hash).
import { neon } from '@neondatabase/serverless';
import { hashPassword } from '../lib/password';
const { USER_ID, PASSWORD, DATABASE_URL } = process.env;
if (!USER_ID || !PASSWORD) { console.error('USER_ID and PASSWORD must be set in .env.local'); process.exit(1); }
const sql = neon(DATABASE_URL!);
await sql.query(`insert into users(user_id, password_hash) values ($1,$2) on conflict (user_id) do update set password_hash = excluded.password_hash`, [USER_ID.trim(), hashPassword(PASSWORD)]);
console.log('login user saved:', USER_ID.trim());
