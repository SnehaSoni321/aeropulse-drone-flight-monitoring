import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTelemetry, getRecentFlights, shouldPersist } from './simulator.js';
import { Flight, Telemetry } from './models.js';

const app = express();
const port = Number(process.env.PORT || 5050);
const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const clientBuildDirectory = path.resolve(appDirectory, '../dist');
const databaseName = process.env.DATABASE_NAME || 'khetgagan_drone';
let mongoState = 'NOT CONFIGURED';
let lastFlightId = '';

app.use(cors());
app.use(express.json());

async function saveTelemetry(reading) {
  if (mongoose.connection.readyState !== 1) return;
  const flightId = reading.flight.id;
  const phase = reading.flight.phase;
  const flightUpdate = {
    $set: {
      droneId: reading.drone.id,
      status: phase,
      startedAt: new Date(reading.flight.startedAt),
      summary: { maxAltitude: reading.maxAltitudeM, distanceKm: reading.distanceKm, areaHa: reading.areaHa, durationSec: reading.flight.elapsedSec },
    },
    $setOnInsert: { flightId },
  };
  if (phase === 'LANDED') flightUpdate.$min = { endedAt: new Date(reading.timestamp) };
  await Flight.findOneAndUpdate(
    { flightId },
    flightUpdate,
    { upsert: true, new: true },
  );
  if (flightId !== lastFlightId || shouldPersist(reading.flight.elapsedSec)) {
    await Telemetry.create({
      droneId: reading.drone.id, flightId, timestamp: new Date(reading.timestamp), position: { lat: reading.position.lat, lng: reading.position.lng },
      altitudeM: reading.altitudeM, speedMs: reading.speedMs, headingDeg: reading.headingDeg, batteryPct: reading.batteryPct,
      signalPct: reading.signalPct, satellites: reading.satellites, tankPct: reading.tankPct, phase,
    });
    lastFlightId = flightId;
  }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'AeroPulse Flight Monitoring API', database: mongoState, mode: process.env.SIMULATOR_MODE === 'false' ? 'telemetry adapter not connected' : 'SIMULATION' }));
app.get('/api/drones', (_req, res) => res.json([{ id: 'AP-04', name: 'AeroPulse 04', model: 'Agri quad · Demo feed', connection: 'ONLINE' }]));
app.get('/api/flights', async (_req, res) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const flights = await Flight.find().sort({ startedAt: -1 }).limit(10).lean();
      return res.json(flights.length ? flights : getRecentFlights());
    }
  } catch { /* use in-memory demo response if Atlas is temporarily unavailable */ }
  return res.json(getRecentFlights());
});
app.get('/api/dashboard', async (_req, res) => {
  const reading = getTelemetry();
  try { await saveTelemetry(reading); } catch { mongoState = 'CONNECTION ERROR'; }
  reading.persistence = mongoose.connection.readyState === 1 ? 'ATLAS CONNECTED' : mongoState;
  res.json(reading);
});

if (process.env.SERVE_CLIENT === 'true') {
  app.use(express.static(clientBuildDirectory));
  app.get('*', (_req, res) => res.sendFile(path.join(clientBuildDirectory, 'index.html')));
}

const httpServer = app.listen(port, () => console.log(`AeroPulse service listening on port ${port}`));
async function shutdown() {
  httpServer.close(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

if (process.env.MONGODB_URI) {
  mongoState = 'CONNECTING';
  const reportConnectionError = () => {
    if (mongoState !== 'CONNECTING') return;
    mongoState = 'CONNECTION ERROR';
    console.warn('Atlas connection failed. Check the cluster address, database user/password, IP access list, and outbound port 27017. The API remains in simulation mode.');
  };
  const connectionTimer = setTimeout(() => {
    reportConnectionError();
    mongoose.disconnect().catch(() => {});
  }, 10000);
  mongoose.connect(process.env.MONGODB_URI, { dbName: databaseName, serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000 })
    .then(() => {
      clearTimeout(connectionTimer);
      mongoState = 'ATLAS CONNECTED';
      console.log(`MongoDB Atlas connected · database: ${databaseName}`);
    })
    .catch(reportConnectionError);
} else {
  console.log(`MongoDB URI not set. Simulation API is available; add MONGODB_URI to .env to enable Atlas history (${databaseName}).`);
}
