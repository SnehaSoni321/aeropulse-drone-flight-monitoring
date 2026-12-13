# AeroPulse — Project ko samajhne ki guide

## 1. Project kya hai?

AeroPulse ek drone-flight monitoring dashboard hai. Ye ek demo aircraft (`AP-04`) ka flight status, altitude, speed, battery, GPS/signal, route, alerts aur flight activity dikhata hai. Is project mein **login nahi hai** aur ye **asli drone se connected nahi hai**. Filhaal server ka simulator demo telemetry banata hai.

Dashboard par OpenStreetMap ka real map background aa sakta hai, lekin marker ke coordinates simulator banata hai. Isliye map real hai; drone ki live location real nahi.

## 2. Data ka poora flow

```text
Node.js simulator
       ↓ demo telemetry banata hai
Express API: GET /api/dashboard
       ↓ React app har 1 second mein fetch karti hai
Dashboard: cards · map · chart · flight cycle · alerts
       ↓ Atlas connected ho toh
MongoDB Atlas: flight summaries + sampled telemetry
```

`fetch` data lane ka browser method hai. `fetch` khud data create nahi karta. Is demo mein data ka source `server/simulator.js` hai. Atlas us data ko save karne ka kaam karta hai; Atlas telemetry ka source nahi hai.

## 3. Flight cycle ka logic

Simulator server ke start hone ke baad guzre hue seconds se flight state nikalta hai:

| Time in demo cycle | State | Kya dikhaya jata hai |
|---|---|---|
| 0–9 sec | `TAKEOFF` | Drone upar chadhta hai |
| 10–69 sec | `MISSION` | Mission/spray pass chalta hai |
| 70–87 sec | `RETURN` | Drone home point ki taraf laut-ta hai |
| 88–95 sec | `LANDING` | Drone neeche utarta hai |
| 96–111 sec | `LANDED` | Flight complete; agle cycle ka intezar |

112 seconds ke baad simulator nayi flight ID ke saath cycle repeat karta hai. UI mein `Pre-flight` step dikhaya gaya hai, lekin current simulator `PRE-FLIGHT` reading generate nahi karta; us visual step ko takeoff shuru hote hi complete maana jata hai.

## 4. Kaun sa data ban raha hai?

- `drone.id`: demo drone ID, `AP-04`
- `flight.id`, `flight.phase`, `flight.elapsedSec`: flight ki pehchan, state aur duration
- `position.lat/lng`: Nashik ke aas-paas ke simulated coordinates
- `altitudeM`, `speedMs`, `verticalSpeedMs`, `headingDeg`: movement readings
- `batteryPct`, `signalPct`, `satellites`: simulated battery aur link/GPS status
- `tankPct`, `distanceKm`, `areaHa`: demo estimates; tank ya area sensor se measure nahi hote
- `history`: chart ke liye aakhri 60 readings
- `trail`: map par aakhri 80 location points
- `events`: flight phase badalne par timeline event

Altitude takeoff mein badhti hai, mission mein lagbhag stable rehti hai, aur return/landing mein girti hai. Battery dheere ghat-ti hai, signal mein utar-chadhav hota hai. Landing ke baad flight metrics freeze hote hain. Flight ka maximum altitude alag se track hota hai.

## 5. Alerts kaise bante hain?

Backend `buildAlerts()` readings par thresholds check karta hai:

- Battery 25% se neeche: low-battery warning
- Signal 72% se neeche: weak-signal warning
- GPS satellites 8 se kam: degraded-GPS alert
- Koi threshold cross na ho: `All systems nominal`

Ye logic demo alerting samjhane ke liye hai; asli aircraft ke safety decisions ke liye use nahi karna.

## 6. Dashboard ke controls

- **Pause feed:** browser ka har-second fetch rokta hai. Server simulator ka waqt nahi rukta; resume par readings aage ke flight time se aa sakti hain.
- **Refresh now:** turant ek nayi API reading maangta hai.
- **Center drone:** map ko current marker par center karta hai.
- **CSV:** chart mein available rolling readings download karta hai; ye poori archived flight export nahi hai.

## 7. Kaunsi technology kya karti hai?

| Technology | Is project mein kaam |
|---|---|
| React | Dashboard components aur changing readings dikhana |
| Vite | Frontend dev server aur production build |
| Express + Node.js | API endpoints aur simulator chalana |
| `fetch` | React page se har second API data lena |
| Leaflet + OpenStreetMap | Map, marker, home point aur route line |
| Recharts | Altitude history chart |
| Mongoose | MongoDB Atlas schemas aur database operations |
| MongoDB Atlas | Flight history ko cloud mein persist karna |
| CSS + Lucide | Responsive styling aur interface icons |

Vite `/api` request ko Express server ke port `5052` par forward karta hai. Frontend default `5173` use karta hai; agar busy ho toh Vite doosra URL print karega.

## 8. Backend API

- `GET /api/health`: API, simulator mode aur Atlas connection ka status
- `GET /api/drones`: demo aircraft list
- `GET /api/dashboard`: latest simulated telemetry, chart history, map trail, events aur alerts
- `GET /api/flights`: Atlas se recent flights; Atlas unavailable ho toh current in-memory flight

Dashboard React app `GET /api/dashboard` ko poll karti hai. Agar Atlas connect hai, backend flight record update karta hai aur telemetry zyada se zyada har 5 seconds mein save karta hai.

## 9. MongoDB Atlas mein kya save hota hai?

Default database name `khetgagan_drone` hai. Pehli successful write par MongoDB `flights` aur `telemetries` collections bana sakta hai.

- `flights`: flight ID, drone ID, phase, start/end time, max altitude, distance, covered area aur duration
- `telemetries`: timestamp, GPS position, altitude, speed, heading, battery, signal, satellites, tank estimate aur phase
- Telemetry documents par 7-day expiry index hai, taaki purana high-frequency demo data free cluster mein hamesha jama na ho

Atlas URI `.env` mein rehti hai; `.gitignore` ise Git se exclude karta hai. URI/password ko chat ya GitHub par share nahi karna. Atlas connect na ho toh API simulator mode mein chalti hai, par history cloud mein save nahi hoti.

## 10. Folder/file guide

```text
khetgagan-flightops/
├── src/
│   ├── App.jsx              Dashboard UI, fetch, map aur controls
│   └── styles.css           Responsive visual design
├── server/
│   ├── index.js             Express API, Atlas connect/save logic
│   ├── simulator.js         Demo drone values, phase aur alerts
│   └── models.js            Flight/telemetry database schemas
├── test/
│   └── simulator.test.js    Simulator aur alert threshold tests
├── .env                    Private local settings; Git mein nahi jati
├── .env.example            Shareable blank configuration template
├── package.json            Commands aur dependencies
└── vite.config.js           Frontend aur API proxy setup
```

## 11. Run aur check kaise karein?

Project folder ke PowerShell/CMD mein:

```powershell
npm run dev
```

Vite jo local URL print kare, use browser mein kholo. Services band karne ke liye usi terminal mein `Ctrl+C` dabao.

Automated simulator checks:

```powershell
npm test
npm run build
```

## 12. Abhi kya real hai aur kya nahi?

**Real project parts:** React UI, Express API, `fetch` pipeline, chart rendering, map library, alert rules, MongoDB Atlas integration code.

**Simulated parts:** drone `AP-04`, GPS coordinates, flight position/route, altitude, speed, battery, signal, satellites aur tank/area values. Koi aircraft telemetry radio/MAVLink feed is project mein abhi connected nahi.

Asli drone ke liye compatible flight controller se telemetry radio/network ke zariye backend tak aani hogi. Backend us feed ko validate karke isi dashboard wale data format mein bhej sakta hai. Sirf browser ya phone GPS se hawa mein udte drone ki location nahi milegi.

## 13. Viva mein project kaise explain karein?

“AeroPulse ek full-stack drone telemetry dashboard hai. Node/Express backend ek demo drone ke readings banata hai. React frontend `fetch` se har second `/api/dashboard` leta hai aur map, charts, flight cycle aur threshold alerts update karta hai. MongoDB Atlas connected ho toh flight summary aur sampled telemetry save hoti hai. Current version simulated feed hai; real drone ke liye telemetry adapter chahiye.”

### Common questions

- **Data kahan se aata hai?** `server/simulator.js` se; abhi real drone se nahi.
- **Live update kaise hota hai?** React `fetch` har second API call karti hai.
- **Map location asli hai?** Map tiles real ho sakte hain; drone coordinates simulated hain.
- **MongoDB ka role kya hai?** Flight summaries aur periodic telemetry history save karna.
- **Ek se zyada drone kaise add honge?** Har reading mein unique `droneId` bhejna, API mein per-drone feed maintain karna, aur UI selector/map markers add karna.
- **Real drone se kaise jodega?** Supported flight-controller telemetry ko backend adapter se parse/validate karke isi API data shape mein dena.
