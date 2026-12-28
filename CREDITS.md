# Credits & Attributions

## Map & Geographic Data
- **OpenStreetMap** (`© OpenStreetMap contributors`, Open Database License / ODbL): Road networks, alleys (*goli*), building footprints, and river waterways for Khulna, Dhaka, Chattogram, Rajshahi, Sylhet, Barishal, Rangpur, Mymensingh, Cox's Bazar, Cumilla, Bogura, and Jashore preprocessed via Overpass API (`scripts/build-osm-regions.mjs`).

## Licensed 3D Models & HDRI Sky
- **HDRI Sky (`public/assets/hdri/sky_1k.hdr`)**: *Kloppenheim 06 (Pure Sky)* by **Poly Haven** — License: **CC0 1.0 Public Domain**.
- **Rigged Player Character (`public/assets/models/character_rigged.glb`)**: *Soldier.glb* from **Three.js Examples** (`mrdoob/three.js`) — License: **MIT**.
- **Rigged NPC Character (`public/assets/models/character_npc.glb`)**: *Xbot.glb* from **Three.js Examples** (`mrdoob/three.js`) — License: **MIT**.
- **Sedan PBR Vehicle (`public/assets/models/car_concept.glb`)**: *CarConcept.glb* from **KhronosGroup / glTF-Sample-Assets** (Darmstadt Graphics Group / Eric Chadwick, base mesh by Unity Fan) — License: **CC BY 4.0**.

## Procedural Assets & Audio
- **Procedural PBR Textures & Bangla Signboards (`src/core/ProceduralAssets.ts`)**: Original project-authored textures (asphalt, sidewalks, bump maps, concrete/brick facades, corrugated tin roofs, terrain, and Bangla shop signboards).
- **Procedural Vehicles (CNG, Easy Bike, Rickshaw, Pickup, Truck, Bus, Motorcycle, Boat)**: Original procedural Three.js geometry (`src/entities/VehicleManager.ts`).
- **Procedural Audio (`src/core/AudioEngine.ts`)**: Original Web Audio API synthesized sound effects.

## Open-Source Libraries
- **Three.js** (MIT License) — WebGPU & WebGL2 3D rendering
- **Rapier3D** (`@dimforge/rapier3d-compat`, Apache-2.0 License) — Rigid-body physics simulation
- **Vite** & **TypeScript** (MIT / Apache-2.0 Licenses)
