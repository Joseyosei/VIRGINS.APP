import mongoose from 'mongoose';
import { readConfig } from './security.mjs';
export default async function connectDB() {
  const config = readConfig();
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10, ...(config.production ? { tls: true } : {}) });
  console.log('MongoDB connected');
}
