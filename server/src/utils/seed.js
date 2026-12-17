import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../config/db.js';
import { getEnvConfig } from '../config/env.js';
import User from '../models/User.js';
import { ROLES } from './roles.js';

dotenv.config();

const DEFAULT_MARKETING_DEMO_PASSWORD =
  process.env.DEMO_MARKETING_PASSWORD || 'Marketing@123';
const DEFAULT_ADVISOR_DEMO_PASSWORD =
  process.env.DEMO_ADVISOR_PASSWORD || 'Admissions@123';

export const SEED_USERS = [
  {
    name: 'Maya Lin',
    email: 'marketing@connected.edu',
    password: DEFAULT_MARKETING_DEMO_PASSWORD,
    role: ROLES.MARKETING_USER,
  },
  {
    name: 'David Morales',
    email: 'admissions@connected.edu',
    password: DEFAULT_ADVISOR_DEMO_PASSWORD,
    role: ROLES.ADMISSIONS_ADVISOR,
  },
];

/**
 * Verifies that demo account seeding is permitted in the current environment.
 * Production environments must opt in via ENABLE_DEMO_ACCOUNTS=true.
 */
export function assertDemoSeedingAllowed() {
  const isProduction = process.env.NODE_ENV === 'production';
  const enabledInDeployment = process.env.ENABLE_DEMO_ACCOUNTS === 'true';

  if (isProduction && !enabledInDeployment) {
    throw new Error(
      'Demo account seeding is disabled in production unless ENABLE_DEMO_ACCOUNTS=true is explicitly configured.'
    );
  }
}

/**
 * Idempotently creates or updates the two Connected University demo accounts using
 * the User model's pre-save bcrypt hashing hook. Never exposes password values.
 */
export async function seedDemoAccounts({ logger = console } = {}) {
  assertDemoSeedingAllowed();

  const seeded = [];

  for (const seedUser of SEED_USERS) {
    const existing = await User.findOne({ email: seedUser.email });
    if (existing) {
      existing.name = seedUser.name;
      existing.role = seedUser.role;
      existing.password = seedUser.password;
      await existing.save();
      logger?.log?.(`Updated demo account: ${seedUser.email} (${seedUser.role})`);
      seeded.push({ email: seedUser.email, role: seedUser.role, action: 'updated' });
    } else {
      await User.create(seedUser);
      logger?.log?.(`Created demo account: ${seedUser.email} (${seedUser.role})`);
      seeded.push({ email: seedUser.email, role: seedUser.role, action: 'created' });
    }
  }

  return seeded;
}

async function runSeedCli() {
  const { mongodbUri } = getEnvConfig();
  if (!mongodbUri) {
    throw new Error('MONGODB_URI is required to run the seed script.');
  }

  await connectDB(mongodbUri);
  try {
    await seedDemoAccounts();
    console.log('Demo seed completed.');
  } finally {
    await disconnectDB();
  }
}

const isEntrypoint =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  runSeedCli().catch(async (error) => {
    console.error('Seed failed:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}
