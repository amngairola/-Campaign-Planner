import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../config/db.js';
import { getEnvConfig } from '../config/env.js';
import User from '../models/User.js';
import { ROLES } from './roles.js';

dotenv.config();

const DEFAULT_SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'ConnectedU#2026';

export const SEED_USERS = [
  {
    name: 'Maya Lin',
    email: 'marketing@connected.edu',
    password: DEFAULT_SEED_PASSWORD,
    role: ROLES.MARKETING_USER,
  },
  {
    name: 'David Morales',
    email: 'admissions@connected.edu',
    password: DEFAULT_SEED_PASSWORD,
    role: ROLES.ADMISSIONS_ADVISOR,
  },
];

async function seedDatabase() {
  const { mongodbUri } = getEnvConfig();
  if (!mongodbUri) {
    throw new Error('MONGODB_URI is required to run the seed script.');
  }

  await connectDB(mongodbUri);

  for (const seedUser of SEED_USERS) {
    const existing = await User.findOne({ email: seedUser.email });
    if (existing) {
      existing.name = seedUser.name;
      existing.role = seedUser.role;
      existing.password = seedUser.password;
      await existing.save();
      console.log(`Updated seed account: ${seedUser.email} (${seedUser.role})`);
    } else {
      await User.create(seedUser);
      console.log(`Created seed account: ${seedUser.email} (${seedUser.role})`);
    }
  }

  await disconnectDB();
  console.log('Seed completed.');
}

seedDatabase().catch(async (error) => {
  console.error('Seed failed:', error.message);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
