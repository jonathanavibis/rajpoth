# Rajpoth: Streets of Bangladesh

An original third-person 3D open-world action game set across seven regions of Bangladesh (**Khulna, Dhaka, Chattogram, Sylhet, Barishal, Mymensingh, and Rangpur**), built with **TypeScript**, **Vite**, **Three.js** (`WebGPURenderer` with automatic `WebGL2` fallback), and **Rapier3D** physics.

## Features
- **OpenStreetMap-Powered Cities**: Real road, alley (*goli*), river, and building footprint data preprocessed into streamed 160m spatial chunks (`public/data/regions/*.json`).
- **7 Playable Regions**: Start in Khulna and travel via highway links or fast travel across Dhaka, Chattogram, Sylhet, Barishal, Mymensingh, and Rangpur.
- **3 Switchable Protagonists**: Play as **Inan**, **Jonathan**, or **Rafi** (renamable in Settings), each with unique stats, stories, and outfits.
- **9 Bangladeshi Vehicles**: CNG Auto-Rickshaw, Easy Bike, Pedal Rickshaw, Mahindra Pickup, Cargo Truck, Local Bus, Motorcycle, Private Sedan, and River Launch Boat — with left-hand traffic AI, fuel, and damage.
- **Atmosphere & Audio**: Procedural PBR materials, equirectangular environment lighting, shadows, day-night cycle, monsoon rain, river fog, and synthesized Web Audio SFX.
- **Gameplay**: Delivery, driving, racing, rescue, and gang missions; fictional weapons (Shonar-9 Pistol, Padma-12 Shotgun, Meghna-47 Rifle); shops, food stalls, garages, clothing stores, bank/safehouse (Taka `৳`), police wanted system, minimap with GPS route, and `localStorage` save/load.
- **Bilingual & Cross-Platform UI**: English & Bangla (`বাংলা`) UI, desktop keyboard/mouse/gamepad, mobile landscape virtual joystick + touch look + context buttons, PWA (`manifest.webmanifest` + `sw.js`), and Capacitor config (`capacitor.config.json`).

## Prerequisites
- Node.js 20+ and npm 10+

## Running Locally
```bash
npm install
npm run dev
```
Open `http://localhost:5173` in a modern browser.

## Rebuilding Any Region from OpenStreetMap
The preprocessing script fetches OpenStreetMap data via Overpass API, compresses distances, and writes chunked static JSON files:
```bash
# Rebuild all 7 regions
npm run osm:build -- --all

# Rebuild a specific region from lat, lon, and radius (meters)
node scripts/build-osm-regions.mjs --region khulna --lat 22.8156 --lon 89.5644 --radius 900 --compression 0.55

# Use offline deterministic blueprint fallback if Overpass is unreachable
node scripts/build-osm-regions.mjs --all --offline
```

## Production Build & Web Deployment
```bash
npm run build
```
Deploy the generated `dist/` directory to any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages). The app includes `public/manifest.webmanifest` and `public/sw.js` for PWA installation.

## Android Packaging (Capacitor)
`capacitor.config.json` is preconfigured with `webDir: "dist"`:
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
npx cap open android
```
Build the signed APK / AAB in Android Studio (landscape orientation recommended).

## Known Limitations & Honest Status
- **3D Models & Audio**: All vehicles, characters, buildings, textures, and sounds are procedurally generated (no external `.glb` or `.mp3` assets), keeping the bundle self-contained and license-clean, though visual detail is stylized/blocky compared to hand-sculpted assets.
- **Interiors & Ragdoll**: Shops and safehouses use exterior interaction beacons and modal UIs rather than walkable building interiors; knocked-out NPCs use simple rotation rather than articulated ragdoll joints.
- **Overpass Custom Regions**: Rebuilding a brand-new custom region name via `build-osm-regions.mjs` generates `public/data/regions/<id>.json`, and adding it to `src/data/regions.json` exposes it on the in-game World Map.
