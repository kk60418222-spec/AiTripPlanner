import mongoose from 'mongoose';

let isConnected = false;

export async function connectToMongo(uri?: string) {
  const mongoUri = uri ?? process.env.MONGODB_URI ?? process.env.VITE_MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is not set.');
  }

  if (isConnected) {
    return mongoose.connection;
  }

  // Use mongoose to connect. This works on Node (server-side) apps.
  // If you plan to connect from the browser, use a server-side proxy instead.
  await mongoose.connect(mongoUri, {
    // options can be adjusted as needed
    // keep default strictQuery to match project TS settings
  } as mongoose.ConnectOptions);

  isConnected = true;
  return mongoose.connection;
}

export async function disconnectMongo() {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
}

export function getMongoose() {
  return mongoose;
}
