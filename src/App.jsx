import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { Activity, AlertTriangle, BatteryCharging, ChevronRight, Clock3, Compass, Crosshair, Database, Download, Gauge, LocateFixed, MapPinned, Navigation, Radio, RefreshCw, Route, Satellite, ShieldCheck, Waves, Zap } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';

const phases = ['PREFLIGHT', 'TAKEOFF', 'MISSION', 'RETURN', 'LANDING', 'LANDED'];
const phaseLabels = ['Pre-flight', 'Takeoff', 'Mission', 'Return home', 'Landing', 'Landed'];
const phaseIndex = (phase) => phases.indexOf(phase);
const fmtTime = (seconds = 0) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const fmtClock = (value) => new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const compassPoint = (degrees = 0) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];

function MapFollow({ center, pulse }) {
  const map = useMap();
  useEffect(() => { if (pulse) map.flyTo(center, 17, { duration: 1.2 }); }, [center, pulse, map]);
  return null;
}

function MetricCard({ label, value, unit, hint, icon: Icon, color = 'green', progress }) {
  return <article className={`metric-card ${color}`}>
    <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={16} strokeWidth={1.8} /></span></div>
    <div className="metric-value">{value}<small>{unit}</small></div>
    {progress != null && <div className="progress-track"><i style={{ width: `${progress}%` }} /></div>}
    <div className="metric-hint">{hint}</div>
  </article>;
}

function App() {
  const [data, setData] = useState(null);
  const [apiState, setApiState] = useState('CONNECTING');
  const [paused, setPaused] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [centerPulse, setCenterPulse] = useState(0);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState(() => window.location.hash.slice(1) || 'overview');

  const fetchDashboard = useCallback(async () => {
    try {
      const response = await fetch('/api/dashboard', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Telemetry API returned ${response.status}`);
      const body = await response.json();
      setData(body); setApiState('ONLINE'); setLastUpdated(new Date()); setError('');
    } catch {
      setApiState('OFFLINE'); setError('Could not reach the API. Start the server with npm run dev.');
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    if (paused) return undefined;
    const timer = window.setInterval(fetchDashboard, 1000);
    return () => window.clearInterval(timer);
  }, [fetchDashboard, paused]);

  const position = useMemo(() => data ? [data.position.lat, data.position.lng] : [19.9975, 73.7898], [data]);
  const trail = useMemo(() => data?.trail?.length ? data.trail : [[19.9975, 73.7898]], [data]);
  const currentPhaseIndex = Math.max(0, phaseIndex(data?.flight?.phase || 'TAKEOFF'));
  const batteryTone = (data?.batteryPct ?? 100) < 25 ? 'red' : (data?.batteryPct ?? 100) < 40 ? 'amber' : 'green';

  const exportCsv = () => {
    if (!data?.history?.length) return;
    const rows = [['timestamp', 'altitude_m', 'speed_m_s', 'battery_pct'], ...data.history.map(p => [p.time, p.altitudeM, p.speedMs, p.batteryPct])];
    const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = `${data.flight.id}-telemetry.csv`; link.click(); URL.revokeObjectURL(link.href);
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#overview"><span className="brand-mark"><Navigation size={19} fill="currentColor" /></span><span>AeroPulse<small>DRONE FLIGHT MONITORING</small></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="nav-list">
        <a className={`nav-link ${activeSection === 'overview' ? 'selected' : ''}`} href="#overview" onClick={() => setActiveSection('overview')}><Activity size={17} /><span>Overview</span><i /></a>
        <a className={`nav-link ${activeSection === 'map' ? 'selected' : ''}`} href="#map" onClick={() => setActiveSection('map')}><MapPinned size={17} /><span>Live tracking</span><i /></a>
        <a className={`nav-link ${activeSection === 'flight-cycle' ? 'selected' : ''}`} href="#flight-cycle" onClick={() => setActiveSection('flight-cycle')}><Route size={17} /><span>Flight cycle</span><i /></a>
        <a className={`nav-link ${activeSection === 'activity-log' ? 'selected' : ''}`} href="#activity-log" onClick={() => setActiveSection('activity-log')}><Clock3 size={17} /><span>Activity log</span><i /></a>
      </nav>
      <div className="sidebar-bottom">
        <div className="environment-card"><div className="env-head"><span className={`status-dot ${apiState === 'ONLINE' ? 'on' : ''}`} />API {apiState === 'ONLINE' ? 'connected' : apiState.toLowerCase()}</div><p>Local telemetry service</p><div className="env-divider" /><div className={`env-head ${data?.persistence === 'CONNECTION ERROR' ? 'env-error' : ''}`}><Database size={13} />{data?.persistence === 'ATLAS CONNECTED' ? 'Atlas connected' : data?.persistence === 'CONNECTION ERROR' ? 'Atlas connection error' : 'Atlas not linked'}</div><p>{data?.persistence === 'ATLAS CONNECTED' ? 'Flight history saving' : data?.persistence === 'CONNECTION ERROR' ? 'Check URI or database access' : 'Simulator mode is ready'}</p></div>
        <div className="demo-disclaimer"><span className="demo-dot" />DEMO TELEMETRY<br /><small>Simulated feed · read-only</small></div>
        <div className="sidebar-footer">AeroPulse <span>v1.0</span></div>
      </div>
    </aside>

    <main className="main-content" id="overview">
      <header className="topbar"><div className="topbar-left"><div className="crumb">Operations <ChevronRight size={13} /> <b>Flight overview</b></div><h1>Flight overview</h1><p>Monitor aircraft telemetry and mission health in real time.</p></div><div className="topbar-actions"><div className={`feed-badge ${paused ? 'paused' : ''}`}><span />{paused ? 'FEED PAUSED' : apiState === 'ONLINE' ? 'LIVE FEED' : apiState}</div></div></header>

      {error && <div className="error-banner"><AlertTriangle size={16} />{error}</div>}
      <section className="flight-summary-card">
        <div className="aircraft-ident"><div className="aircraft-icon"><Navigation size={19} /></div><div><div className="aircraft-title">{data?.drone?.name || 'AeroPulse 04'} <span className="sim-tag">SIMULATED</span></div><div className="aircraft-sub">{data?.drone?.model || 'Agricultural quadcopter'} <span>·</span> Test field, Nashik</div></div></div>
        <div className="flight-id"><span>ACTIVE FLIGHT</span><b>{data?.flight?.id || 'FL-LOADING'}</b></div>
        <div className="flight-duration"><Clock3 size={15} /><div><span>FLIGHT TIME</span><b>{fmtTime(data?.flight?.elapsedSec)}</b></div></div>
        <div className="flight-status"><span className="status-dot on" />{data?.flight?.phase?.replace('_', ' ') || 'CONNECTING'}</div>
      </section>

      <section className="metrics-grid" aria-label="Flight telemetry">
        <MetricCard label="ALTITUDE" value={data?.altitudeM?.toFixed(1) ?? '—'} unit="m" hint="Above ground level" icon={Waves} />
        <MetricCard label="GROUND SPEED" value={data?.speedMs?.toFixed(1) ?? '—'} unit="m/s" hint={`${data?.verticalSpeedMs > 0 ? '+' : ''}${data?.verticalSpeedMs?.toFixed(1) ?? '—'} m/s vertical`} icon={Gauge} color="blue" />
        <MetricCard label="BATTERY" value={data?.batteryPct ?? '—'} unit="%" hint="Estimated reserve" icon={BatteryCharging} color={batteryTone} progress={data?.batteryPct ?? 0} />
        <MetricCard label="SIGNAL / GPS" value={data?.signalPct ?? '—'} unit="%" hint={`${data?.satellites ?? '—'} satellites locked`} icon={Satellite} color="purple" progress={data?.signalPct ?? 0} />
      </section>

      <section className="content-grid">
        <div className="primary-column">
          <article className="panel map-panel" id="map">
            <div className="panel-heading"><div><div className="panel-title">Live aircraft location</div><div className="panel-subtitle">GPS position and recent flight path</div></div><button className="map-action" onClick={() => setCenterPulse(v => v + 1)}><LocateFixed size={14} />Center drone</button></div>
            <div className="map-wrap">
              <MapContainer center={position} zoom={16} scrollWheelZoom className="flight-map">
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <MapFollow center={position} pulse={centerPulse} />
                {trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: '#258254', weight: 3, opacity: .78, dashArray: '7 7' }} />}
                <CircleMarker center={position} radius={9} pathOptions={{ color: '#fff', weight: 4, fillColor: '#14734a', fillOpacity: 1 }}><Tooltip>AeroPulse 04 · {data?.flight?.phase || 'Connecting'}</Tooltip></CircleMarker>
                <CircleMarker center={[data?.position?.homeLat ?? 19.9975, data?.position?.homeLng ?? 73.7898]} radius={6} pathOptions={{ color: '#fff', weight: 3, fillColor: '#d49536', fillOpacity: 1 }}><Tooltip>Home point</Tooltip></CircleMarker>
              </MapContainer>
              <div className="map-live-label"><span className="status-dot on" />DRONE POSITION</div>
              <div className="map-coordinates"><Crosshair size={13} /><span>{data?.position?.lat?.toFixed(6) ?? '—'}° N</span><span className="coord-sep">/</span><span>{data?.position?.lng?.toFixed(6) ?? '—'}° E</span></div>
              <div className="map-scale"><span>GPS LOCK</span><b>{data?.satellites ?? '—'} SAT</b></div>
            </div>
            <div className="map-footer"><span><i className="legend-drone" />Aircraft</span><span><i className="legend-home" />Home point</span><span className="map-heading"><Compass size={13} /> Heading <b>{String(data?.headingDeg ?? 0).padStart(3, '0')}°</b></span><span className="map-updated">Updated {lastUpdated ? fmtClock(lastUpdated) : '—'}</span></div>
          </article>

          <article className="panel chart-panel">
            <div className="panel-heading"><div><div className="panel-title">Flight telemetry</div><div className="panel-subtitle">Altitude profile · rolling last 60 readings</div></div><div className="chart-legend"><span><i />Altitude</span><span className="legend-battery"><i />Battery</span></div></div>
            <div className="chart-area"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data?.history || []} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
              <defs><linearGradient id="altFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#27865d" stopOpacity={.2} /><stop offset="100%" stopColor="#27865d" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke="#edf1ed" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="time" tickFormatter={(v) => fmtClock(v)} tick={{ fontSize: 10, fill: '#89948d' }} axisLine={false} tickLine={false} minTickGap={50} />
              <YAxis tick={{ fontSize: 10, fill: '#89948d' }} axisLine={false} tickLine={false} unit=" m" />
              <ChartTooltip labelFormatter={(v) => fmtClock(v)} formatter={(value, name) => [`${value}${name === 'Altitude' ? ' m' : ' %'}`, name]} contentStyle={{ borderRadius: 8, border: '1px solid #e6ece7', fontSize: 11, boxShadow: '0 8px 25px #1e332412' }} />
              <Area type="monotone" name="Altitude" dataKey="altitudeM" stroke="#218254" strokeWidth={2.2} fill="url(#altFill)" isAnimationActive={false} dot={false} activeDot={{ r: 4, fill: '#218254', stroke: '#fff', strokeWidth: 2 }} />
            </AreaChart></ResponsiveContainer></div>
          </article>

          <article className="panel cycle-panel" id="flight-cycle">
            <div className="panel-heading"><div><div className="panel-title">Flight cycle</div><div className="panel-subtitle">Current mission progression</div></div><span className="cycle-state">{data?.flight?.phase?.replace('_', ' ') || 'WAITING'}</span></div>
            <div className="cycle-track">{phaseLabels.map((label, i) => <div className={`cycle-step ${i < currentPhaseIndex ? 'done' : i === currentPhaseIndex ? 'current' : ''}`} key={label}><div className="cycle-node">{i < currentPhaseIndex ? <span>✓</span> : <b>{String(i + 1).padStart(2, '0')}</b>}</div><div className="cycle-label">{label}</div>{i < phaseLabels.length - 1 && <i className="cycle-line" />}</div>)}</div>
          </article>
        </div>

        <aside className="secondary-column">
          <article className="panel safety-panel">
            <div className="panel-heading"><div><div className="panel-title">Safety & system health</div><div className="panel-subtitle">Live threshold checks</div></div><span className="health-indicator"><ShieldCheck size={14} />{(data?.alerts || []).some(a => a.level !== 'normal') ? 'REVIEW' : 'NOMINAL'}</span></div>
            <div className="alert-list">{(data?.alerts || [{ level: 'normal', title: 'Waiting for telemetry', detail: 'Connecting to the local API' }]).map((alert, index) => <div className={`alert-item ${alert.level}`} key={`${alert.title}-${index}`}><span className="alert-icon">{alert.level === 'normal' ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}</span><div><b>{alert.title}</b><small>{alert.detail}</small></div><span className="alert-check">{alert.level === 'normal' ? 'OK' : '!'}</span></div>)}</div>
            <div className="health-grid"><div><span>GPS FIX</span><b><i className={`status-dot ${data?.satellites >= 8 ? 'on' : ''}`} />{data?.satellites < 8 ? 'WEAK FIX' : '3D LOCK'}</b></div><div><span>LINK</span><b><i className={`status-dot ${apiState === 'ONLINE' ? 'on' : ''}`} />{apiState === 'ONLINE' ? 'CONNECTED' : 'WAITING'}</b></div></div>
          </article>

          <article className="panel detail-panel">
            <div className="panel-heading"><div><div className="panel-title">Aircraft details</div><div className="panel-subtitle">Onboard system readings</div></div></div>
            <div className="detail-row"><span><Compass size={14} />Heading / direction</span><b>{String(data?.headingDeg ?? 0).padStart(3, '0')}° <small>{compassPoint(data?.headingDeg)}</small></b></div>
            <div className="detail-row"><span><Zap size={14} />Vertical speed</span><b>{data?.verticalSpeedMs > 0 ? '+' : ''}{data?.verticalSpeedMs?.toFixed(1) ?? '—'} <small>m/s</small></b></div>
            <div className="detail-row"><span><Waves size={14} />Spray tank</span><b>{Math.round(data?.tankPct ?? 0)}<small>%</small></b></div>
            <div className="detail-row"><span><Gauge size={14} />Maximum altitude</span><b>{data?.maxAltitudeM?.toFixed(1) ?? '—'} <small>m</small></b></div>
            <div className="detail-row"><span><Route size={14} />Distance flown</span><b>{data?.distanceKm?.toFixed(2) ?? '—'} <small>km</small></b></div>
            <div className="detail-row"><span><MapPinned size={14} />Area covered</span><b>{data?.areaHa?.toFixed(2) ?? '—'} <small>ha</small></b></div>
            <div className="detail-row"><span><Database size={14} />Data source</span><b className="source-value"><span className="status-dot on" />{data?.persistence === 'ATLAS CONNECTED' ? 'ATLAS + SIM' : 'SIMULATOR'}</b></div>
          </article>

          <article className="panel activity-panel" id="activity-log">
            <div className="panel-heading"><div><div className="panel-title">Flight activity</div><div className="panel-subtitle">Latest system events</div></div><button className="text-button" onClick={exportCsv}><Download size={14} />CSV</button></div>
            <div className="event-list">{(data?.events || []).slice(0, 5).map((event, index) => <div className="event-row" key={event.id || index}><div className={`event-dot ${index === 0 ? 'recent' : ''}`} /><time>{fmtClock(event.time)}</time><span>{event.message}</span></div>)}</div>
          </article>
          <div className="feed-controls"><button onClick={() => setPaused(v => !v)}><Radio size={14} />{paused ? 'Resume feed' : 'Pause feed'}</button><button onClick={fetchDashboard}><RefreshCw size={14} />Refresh now</button></div>
        </aside>
      </section>
      <footer className="page-footer"><span><span className="status-dot on" />API {apiState === 'ONLINE' ? 'healthy' : 'disconnected'}</span><span>Coordinates and sensor readings are simulated for this demo. Not connected to a real aircraft.</span></footer>
    </main>
  </div>;
}

export default App;
