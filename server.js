import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { createProxyMiddleware } from 'http-proxy-middleware';
import path from 'path';
import fs from 'fs';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error('Error: MONGODB_URI is not defined in .env file');
  process.exit(1);
}

let usersCollection;
let tripsCollection;

async function connectWithRetries(maxRetries = 5, delayMs = 2000) {
  // Warn on likely-unencoded password
  const atCount = (uri.match(/@/g) || []).length;
  if (atCount >= 2) {
    console.warn(
      'Warning: your MONGODB_URI appears to contain an unencoded "@" in the password.\n' +
        'If authentication fails, URL-encode special characters in the password (for example "@" -> "%40").'
    );
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`MongoDB: attempt ${attempt} to connect...`);
      await mongoose.connect(uri, {
        // you can add options here if needed
      });

      // set up collection handles
      const db = mongoose.connection.db;
      usersCollection = db.collection('users');
      tripsCollection = db.collection('trips');

      // ping
      await db.command({ ping: 1 });
      console.log('MongoDB connected and pinged successfully');
      return true;
    } catch (err) {
      console.error(`MongoDB connect attempt ${attempt} failed:`, err?.message ?? err);
      if (attempt < maxRetries) {
        console.log(`Retrying in ${delayMs}ms...`);
        await new Promise((r) => setTimeout(r, delayMs));
      } else {
        console.error('MongoDB: all connection attempts failed.');
        return false;
      }
    }
  }
}

// Helper to ensure DB is connected
const ensureDb = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(500).json({ error: 'Database connection not established' });
  }
  next();
};

// --- Auth Routes ---

app.post('/api/auth/signup', ensureDb, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const existingUser = await usersCollection.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ error: "User already exists" });
    }

    const newUser = { email: email.toLowerCase(), password }; // Note: Hash passwords in production!
    await usersCollection.insertOne(newUser);
    res.status(201).json({ message: "User created successfully", email: newUser.email });
  } catch (error) {
    res.status(500).json({ error: "Server error during signup" });
  }
});

app.post('/api/auth/login', ensureDb, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const user = await usersCollection.findOne({ email: email.toLowerCase() });
    if (!user || user.password !== password) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    res.json({ message: "Login successful", email: user.email });
  } catch (error) {
    res.status(500).json({ error: "Server error during login" });
  }
});

app.post('/api/auth/reset-password', ensureDb, async (req, res) => {
    const { email, newPassword } = req.body;
    try {
        const result = await usersCollection.updateOne(
            { email: email.toLowerCase() },
            { $set: { password: newPassword } }
        );
        if (result.matchedCount === 0) {
            return res.status(404).json({ error: "User not found" });
        }
        res.json({ message: "Password updated successfully" });
    } catch (error) {
        res.status(500).json({ error: "Server error resetting password" });
    }
});

// --- Trip Routes ---

app.get('/api/trips/:email', ensureDb, async (req, res) => {
  const { email } = req.params;
  try {
    const trips = await tripsCollection.find({ email: email.toLowerCase() }).toArray();
    res.json(trips);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch trips" });
  }
});

app.post('/api/trips', ensureDb, async (req, res) => {
  const tripData = req.body; // Expects { id, email, userInput, generatedPlan }
  if (!tripData.email || !tripData.generatedPlan) {
    return res.status(400).json({ error: "Invalid trip data" });
  }

  try {
    // If saving a trip, we insert it. ID is handled by client or we can let mongo generate _id
    // The client sends 'id' which we can use as a unique reference or use for updates
    await tripsCollection.insertOne(tripData);
    res.status(201).json({ message: "Trip saved successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to save trip" });
  }
});

app.put('/api/trips/:id', ensureDb, async (req, res) => {
    const { id } = req.params;
    const { userInput, generatedPlan } = req.body;

    try {
        const result = await tripsCollection.updateOne(
            { id: id },
            { $set: { userInput, generatedPlan } }
        );
        if (result.matchedCount === 0) {
            return res.status(404).json({ error: "Trip not found" });
        }
        res.json({ message: "Trip updated successfully" });
    } catch (error) {
        res.status(500).json({ error: "Failed to update trip" });
    }
});

app.delete('/api/trips/:id', ensureDb, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await tripsCollection.deleteOne({ id: id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Trip not found" });
    }
    res.json({ message: "Trip deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete trip" });
  }
});

// --- Simplified Trip Save/Retrieve Endpoints ---

app.post('/api/save-trip', ensureDb, async (req, res) => {
  const { email, tripId, userInput, generatedPlan } = req.body;
  if (!email || !tripId) {
    return res.status(400).json({ error: "Email and tripId are required" });
  }

  try {
    const tripRecord = {
      email: email.toLowerCase(),
      tripId,
      userInput,
      generatedPlan,
      savedAt: new Date()
    };
    await tripsCollection.insertOne(tripRecord);
    res.status(201).json({ message: "Trip saved successfully", tripId });
  } catch (error) {
    res.status(500).json({ error: "Failed to save trip" });
  }
});

app.get('/api/get-trips/:email', ensureDb, async (req, res) => {
  const { email } = req.params;
  try {
    const trips = await tripsCollection.find({ email: email.toLowerCase() }).toArray();
    res.json(trips);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch trips" });
  }
});

// Serve only the API here. During development the frontend runs separately (Vite on port 5173).
// In production we'll serve built static files from `dist`.
if (process.env.NODE_ENV !== 'production') {
  // Development: don't attempt to run or proxy Vite here. Start DB connection in background and start server.
  connectWithRetries().catch((e) => console.error('connectWithRetries error:', e));
  app.get('/', (_req, res) => {
    res.send(`<h1>API server</h1><p>Frontend runs separately during development. Start it with <code>npm run dev</code> (Vite on port 5173).</p><p>API endpoints are under <code>/api/*</code>. Server listening on port ${PORT}.</p>`);
  });
  app.listen(PORT, () => {
    console.log(`API server running on http://localhost:${PORT} (frontend runs separately on http://localhost:5173)`);
  });
} else {
  // production: serve built files from dist
  const distPath = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  connectWithRetries().catch((e) => console.error('connectWithRetries error:', e));

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}