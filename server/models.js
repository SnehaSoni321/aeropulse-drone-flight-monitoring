import mongoose from 'mongoose';

const flightSchema = new mongoose.Schema({
  flightId: { type: String, unique: true, required: true },
  droneId: { type: String, required: true, index: true },
  status: { type: String, default: 'TAKEOFF' },
  startedAt: { type: Date, default: Date.now },
  endedAt: Date,
  summary: { maxAltitude: Number, distanceKm: Number, areaHa: Number, durationSec: Number },
}, { timestamps: true });

const telemetrySchema = new mongoose.Schema({
  droneId: { type: String, required: true, index: true },
  flightId: { type: String, required: true, index: true },
  timestamp: { type: Date, default: Date.now, index: true },
  position: { lat: Number, lng: Number },
  altitudeM: Number,
  speedMs: Number,
  headingDeg: Number,
  batteryPct: Number,
  signalPct: Number,
  satellites: Number,
  tankPct: Number,
  phase: String,
}, { versionKey: false });
telemetrySchema.index({ timestamp: 1 }, { expireAfterSeconds: 604800 });

export const Flight = mongoose.models.Flight || mongoose.model('Flight', flightSchema);
export const Telemetry = mongoose.models.Telemetry || mongoose.model('Telemetry', telemetrySchema);
