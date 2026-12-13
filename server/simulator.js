import { randomUUID } from 'node:crypto';

const DRONE_ID = 'AP-04';
const HOME = { lat: 19.9975, lng: 73.7898 };
const startedAt = Date.now();
let lastSavedSecond = -5;
const makeFlightId = () => `FL-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
let currentFlightId = makeFlightId();
let previousPhase = '';
let flightMaxAltitude = 0;
const history = [];
const events = [];
const trail = [];

function phaseAt(t) {
  if (t < 10) return 'TAKEOFF';
  if (t < 70) return 'MISSION';
  if (t < 88) return 'RETURN';
  if (t < 96) return 'LANDING';
  return 'LANDED';
}

export function getTelemetry() {
  const elapsed = Math.floor((Date.now() - startedAt) / 1000) % 112;
  const phase = phaseAt(elapsed);
  const flightElapsedSec = Math.min(elapsed, 96);
  if (previousPhase === 'LANDED' && phase === 'TAKEOFF') {
    currentFlightId = makeFlightId();
    flightMaxAltitude = 0;
    lastSavedSecond = -5;
  }
  if (phase !== previousPhase) {
    events.unshift({ id: randomUUID(), time: new Date().toISOString(), phase, message: phaseMessages[phase] });
    previousPhase = phase;
    events.splice(8);
  }
  const altitudeM = phase === 'TAKEOFF' ? Math.min(32, elapsed * 3.4) : phase === 'MISSION' ? 31 + Math.sin(elapsed / 6) * 1.4 : phase === 'RETURN' ? Math.max(7, 31 - (elapsed - 70) * 1.1) : phase === 'LANDING' ? Math.max(0, 8 - (elapsed - 88)) : 0;
  const batteryPct = Math.max(12, 100 - Math.floor(flightElapsedSec * 0.9));
  const headingDeg = (54 + flightElapsedSec * 5) % 360;
  const latitude = HOME.lat + Math.sin(flightElapsedSec / 13) * 0.0011;
  const longitude = HOME.lng + Math.cos(flightElapsedSec / 14) * 0.0013;
  const signalPct = Math.round(79 + Math.sin(flightElapsedSec / 9) * 18);
  const speedMs = phase === 'LANDED' ? 0 : phase === 'RETURN' ? 6.8 : phase === 'LANDING' ? 1.2 : 4.7 + Math.sin(elapsed / 5) * 0.4;
  const telemetry = {
    drone: { id: DRONE_ID, name: 'AeroPulse 04', model: 'Agri quad · Demo feed', connection: 'ONLINE' },
    flight: { id: currentFlightId, phase, elapsedSec: flightElapsedSec, startedAt: new Date(Date.now() - flightElapsedSec * 1000).toISOString() },
    timestamp: new Date().toISOString(),
    position: { lat: Number(latitude.toFixed(6)), lng: Number(longitude.toFixed(6)), homeLat: HOME.lat, homeLng: HOME.lng },
    altitudeM: Number(altitudeM.toFixed(1)), speedMs: Number(speedMs.toFixed(1)), verticalSpeedMs: Number((phase === 'LANDED' ? 0 : phase === 'TAKEOFF' ? 3.4 : phase === 'LANDING' ? -1 : Math.sin(flightElapsedSec / 4) * 0.3).toFixed(1)),
    headingDeg: Math.round(headingDeg), batteryPct, signalPct, satellites: signalPct < 68 ? 6 : signalPct < 80 ? 10 : 14,
    tankPct: Math.max(0, 100 - Math.max(0, flightElapsedSec - 10) * 0.9), distanceKm: Number((Math.max(0, flightElapsedSec - 8) * 0.004).toFixed(2)),
    areaHa: Number((Math.max(0, flightElapsedSec - 10) * 0.0015).toFixed(2)),
  };
  flightMaxAltitude = Math.max(flightMaxAltitude, altitudeM);
  telemetry.maxAltitudeM = Number(flightMaxAltitude.toFixed(1));
  trail.push([latitude, longitude]);
  if (trail.length > 80) trail.shift();
  history.push({ time: telemetry.timestamp, altitudeM: telemetry.altitudeM, speedMs: telemetry.speedMs, batteryPct });
  if (history.length > 60) history.shift();
  return { ...telemetry, history: [...history], trail: [...trail], events: [...events], alerts: buildAlerts(telemetry), persistence: 'Atlas not configured' };
}

const phaseMessages = { TAKEOFF: 'Pre-flight checks passed · takeoff', MISSION: 'Mission started · telemetry nominal', RETURN: 'Mission pass complete · return to home', LANDING: 'Home point reached · landing', LANDED: 'Flight complete · aircraft landed' };
export function buildAlerts(t) {
  const alerts = [];
  if (t.batteryPct < 25) alerts.push({ level: 'warning', title: 'Battery reserve low', detail: `${t.batteryPct}% remaining · return recommended` });
  if (t.signalPct < 72) alerts.push({ level: 'warning', title: 'Telemetry signal weak', detail: `${t.signalPct}% link quality` });
  if (t.satellites < 8) alerts.push({ level: 'critical', title: 'GPS lock degraded', detail: `${t.satellites} satellites visible` });
  if (!alerts.length) alerts.push({ level: 'normal', title: 'All systems nominal', detail: `${t.satellites} GPS satellites · secure flight envelope` });
  return alerts;
}

export function getRecentFlights() {
  return [{ id: currentFlightId, droneId: DRONE_ID, phase: previousPhase || 'TAKEOFF', startedAt: new Date(startedAt).toISOString(), status: previousPhase === 'LANDED' ? 'COMPLETED' : 'IN PROGRESS' }];
}

export function shouldPersist(elapsedSec) {
  if (elapsedSec < lastSavedSecond) lastSavedSecond = -5;
  if (elapsedSec - lastSavedSecond >= 5) { lastSavedSecond = elapsedSec; return true; }
  return false;
}
