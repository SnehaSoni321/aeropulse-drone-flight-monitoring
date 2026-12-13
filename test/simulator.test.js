import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAlerts, getTelemetry } from '../server/simulator.js';

test('simulator returns bounded telemetry for the demo aircraft', () => {
  const reading = getTelemetry();
  assert.equal(reading.drone.id, 'AP-04');
  assert.ok(['TAKEOFF', 'MISSION', 'RETURN', 'LANDING', 'LANDED'].includes(reading.flight.phase));
  assert.ok(reading.flight.elapsedSec >= 0 && reading.flight.elapsedSec <= 96);
  assert.ok(reading.batteryPct >= 12 && reading.batteryPct <= 100);
  assert.ok(reading.signalPct >= 0 && reading.signalPct <= 100);
  assert.ok(reading.maxAltitudeM >= reading.altitudeM);
  assert.ok(Number.isFinite(reading.position.lat) && Number.isFinite(reading.position.lng));
});

test('rolling telemetry and map trail stay bounded', () => {
  let reading;
  for (let i = 0; i < 85; i += 1) reading = getTelemetry();
  assert.equal(reading.history.length, 60);
  assert.ok(reading.trail.length <= 80);
});

test('safety rules raise low battery, weak signal, and degraded GPS alerts', () => {
  const alerts = buildAlerts({ batteryPct: 20, signalPct: 68, satellites: 6 });
  assert.equal(alerts.length, 3);
  assert.ok(alerts.some(alert => alert.title === 'Battery reserve low'));
  assert.ok(alerts.some(alert => alert.title === 'Telemetry signal weak'));
  assert.ok(alerts.some(alert => alert.title === 'GPS lock degraded'));
});

test('nominal telemetry reports all systems nominal', () => {
  const alerts = buildAlerts({ batteryPct: 88, signalPct: 92, satellites: 14 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].level, 'normal');
});
