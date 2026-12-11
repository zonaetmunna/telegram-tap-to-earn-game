import mongoose from 'mongoose';
import { env } from '../config/env.js';

// Profiles, levels and game config live here, so the API refuses to start without MongoDB.
export async function connectDb(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  console.log('mongodb connected');
}
