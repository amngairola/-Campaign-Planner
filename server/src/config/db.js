import mongoose from 'mongoose';

/**
 * Connects Mongoose to the configured MongoDB instance.
 */
export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to establish a database connection.');
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  return conn;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
