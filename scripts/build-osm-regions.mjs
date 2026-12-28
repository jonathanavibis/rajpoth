#!/usr/bin/env node
/**
 * Rajpoth: Streets of Bangladesh — OSM Region Preprocessor
 *
 * Queries OpenStreetMap via Overpass API for any (lat, lon, radius) and
 * compresses distances into chunked static JSON files for fast streaming.
 * Falls back cleanly to a deterministic city blueprint if Overpass is offline.
 *
 * Usage:
 *   node scripts/build-osm-regions.mjs --all
 *   node scripts/build-osm-regions.mjs --region khulna --lat 22.8156 --lon 89.5644 --radius 900
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REGIONS_PATH = path.join(ROOT, 'src', 'data', 'regions.json');
const OUT_DIR = path.join(ROOT, 'public', 'data', 'regions');

const CHUNK_SIZE = 160;
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--all') {
      args.all = true;
    } else if (token === '--offline') {
      args.offline = true;
    } else if (token.startsWith('--') && i + 1 < argv.length) {
      args[token.slice(2)] = argv[++i];
    }
  }
  return args;
}

function projectLatLon(lat, lon, centerLat, centerLon, compression) {
  const metersPerDegLat = 111320;
  const metersPerDegLon = 111320 * Math.cos((centerLat * Math.PI) / 180);
  const x = (lon - centerLon) * metersPerDegLon * compression;
  const z = -(lat - centerLat) * metersPerDegLat * compression;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

function roadWidthAndType(highway) {
  switch (highway) {
    case 'motorway':
    case 'trunk':
    case 'primary':
      return { kind: 'primary', width: 11 };
    case 'secondary':
    case 'tertiary':
      return { kind: 'secondary', width: 8.5 };
    case 'residential':
    case 'unclassified':
      return { kind: 'street', width: 6.2 };
    case 'living_street':
    case 'service':
    case 'footway':
    case 'pedestrian':
    case 'path':
    default:
      return { kind: 'goli', width: 3.4 };
  }
}

function seededRandom(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function fetchOverpass(lat, lon, radius) {
  const query = `
[out:json][timeout:18];
(
  way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian)$"](around:${radius},${lat},${lon});
  way["building"](around:${Math.min(radius, 650)},${lat},${lon});
  way["waterway"~"^(river|canal)$"](around:${radius},${lat},${lon});
);
out body;
>;
out skel qt;
`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'Rajpoth-Game-OSM-Preprocessor/1.0'
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseOverpassToCity(osmData, region) {
  const nodes = new Map();
  for (const el of osmData.elements || []) {
    if (el.type === 'node') {
      nodes.set(el.id, [el.lat, el.lon]);
    }
  }

  const roads = [];
  const rawBuildings = [];
  const rivers = [];
  const maxExtent = region.radius * region.compression * 0.95;

  for (const el of osmData.elements || []) {
    if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
    const pts = [];
    let outOfBounds = true;
    for (const nid of el.nodes) {
      const ll = nodes.get(nid);
      if (!ll) continue;
      const [x, z] = projectLatLon(ll[0], ll[1], region.lat, region.lon, region.compression);
      if (Math.abs(x) <= maxExtent && Math.abs(z) <= maxExtent) outOfBounds = false;
      pts.push([x, z]);
    }
    if (pts.length < 2 || outOfBounds) continue;

    const tags = el.tags || {};
    if (tags.highway) {
      const { kind, width } = roadWidthAndType(tags.highway);
      roads.push({
        id: `r_${el.id}`,
        name: tags.name || tags['name:bn'] || '',
        kind,
        width,
        points: pts
      });
    } else if (tags.building && pts.length >= 3) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of pts) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const w = Math.max(5, Math.min(36, maxX - minX));
      const d = Math.max(5, Math.min(36, maxZ - minZ));
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const levels = Number(tags['building:levels']) || (w * d > 320 ? 4 : 2);
      const height = Math.max(4.5, Math.min(32, levels * 3.4));
      rawBuildings.push({ id: `b_${el.id}`, x: cx, z: cz, w, d, h: height, levels, tag: tags.building });
    } else if (tags.waterway) {
      rivers.push({
        id: `w_${el.id}`,
        name: tags.name || region.riverName,
        width: tags.waterway === 'river' ? 58 : 22,
        points: pts
      });
    }
  }

  // Filter buildings that overlap roads/rivers and align them to face the nearest road
  const buildings = [];
  for (const b of rawBuildings) {
    let overlaps = false;
    let nearestDist = Infinity;
    let nearestRot = 0;

    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const [x1, z1] = r.points[i];
        const [x2, z2] = r.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.z - z1) * dz) / len2));
        const px = x1 + t * dx;
        const pz = z1 + t * dz;
        const dist = Math.hypot(b.x - px, b.z - pz);
        if (dist < r.width * 0.5 + Math.max(b.w, b.d) * 0.48 + 1.4) {
          overlaps = true;
          break;
        }
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestRot = Math.atan2(dx, dz);
        }
      }
      if (overlaps) break;
    }
    if (overlaps) continue;

    for (const rv of rivers) {
      for (let i = 0; i < rv.points.length - 1; i++) {
        const [x1, z1] = rv.points[i];
        const [x2, z2] = rv.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.z - z1) * dz) / len2));
        if (Math.hypot(b.x - (x1 + t * dx), b.z - (z1 + t * dz)) < rv.width * 0.5 + Math.max(b.w, b.d) * 0.5) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) break;
    }
    if (overlaps) continue;

    // Zone classification
    const distCenter = Math.hypot(b.x, b.z);
    let style = 'residential';
    if (b.tag === 'industrial' || b.tag === 'warehouse') style = 'industrial';
    else if (b.levels >= 5 || (distCenter < 110 && b.w * b.d > 220)) style = 'commercial';
    else if (distCenter < 180) style = b.levels >= 3 ? 'apartment' : 'shop';
    else if (distCenter > 300) style = 'village';

    buildings.push({
      id: b.id,
      x: Number(b.x.toFixed(2)),
      z: Number(b.z.toFixed(2)),
      w: Number(b.w.toFixed(2)),
      d: Number(b.d.toFixed(2)),
      h: Number(b.h.toFixed(2)),
      rot: Number(nearestRot.toFixed(3)),
      style
    });
  }

  return { roads, buildings, rivers };
}

function generateAuthenticBlueprint(region) {
  const rand = seededRandom(region.id);
  const roads = [];
  const buildings = [];
  const rivers = [];

  const extent = Math.round(region.radius * region.compression * 0.85); // ~420m half-size
  const step = 68;

  // Primary cross avenues
  roads.push({
    id: `${region.id}_main_ew`,
    name: `${region.name} Sadar Road`,
    kind: 'primary',
    width: 11.5,
    points: [[-extent, 0], [-90, 6], [0, 0], [110, -4], [extent * 0.72, 0]]
  });
  roads.push({
    id: `${region.id}_main_ns`,
    name: `${region.name} KDA Avenue`,
    kind: 'primary',
    width: 11.5,
    points: [[0, -extent], [-5, -100], [0, 0], [4, 110], [0, extent]]
  });

  // Ring road
  const rDist = Math.round(extent * 0.56);
  roads.push({
    id: `${region.id}_ring`,
    name: 'Outer Bypass',
    kind: 'secondary',
    width: 8.5,
    points: [
      [-rDist, -rDist],
      [rDist * 0.75, -rDist],
      [rDist * 0.75, rDist],
      [-rDist, rDist],
      [-rDist, -rDist]
    ]
  });

  // Secondary grid streets
  for (let offset = -step * 3; offset <= step * 3; offset += step) {
    if (Math.abs(offset) < 15) continue;
    roads.push({
      id: `${region.id}_st_h_${offset}`,
      name: '',
      kind: 'street',
      width: 6.2,
      points: [[-extent * 0.78, offset], [extent * 0.65, offset]]
    });
    if (offset < extent * 0.6) {
      roads.push({
        id: `${region.id}_st_v_${offset}`,
        name: '',
        kind: 'street',
        width: 6.2,
        points: [[offset, -extent * 0.85], [offset, extent * 0.85]]
      });
    }
  }

  // Narrow Bangladeshi alleys (goli)
  for (let i = 0; i < 18; i++) {
    const gx = Math.round((rand() - 0.55) * extent * 1.1);
    const gz = Math.round((rand() - 0.5) * extent * 1.2);
    const horiz = rand() > 0.5;
    const len = 34 + rand() * 32;
    roads.push({
      id: `${region.id}_goli_${i}`,
      name: 'Goli',
      kind: 'goli',
      width: 3.3,
      points: horiz ? [[gx, gz], [gx + len, gz + (rand() - 0.5) * 4]] : [[gx, gz], [gx + (rand() - 0.5) * 4, gz + len]]
    });
  }

  // River on east/south side depending on region
  const riverX = region.id === 'dhaka' ? -235 : 230;
  rivers.push({
    id: `${region.id}_river_main`,
    name: region.riverName,
    width: 96,
    points: [
      [riverX - 18, -extent - 80],
      [riverX + 8, -140],
      [riverX + 16, 0],
      [riverX + 6, 150],
      [riverX - 12, extent + 80]
    ]
  });

  // Helper to check if point is too close to any road or river
  const tooCloseToRoadOrRiver = (bx, bz, bw, bd) => {
    const pad = Math.max(bw, bd) * 0.5 + 6.5;
    for (const r of roads) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const [x1, z1] = r.points[i];
        const [x2, z2] = r.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((bx - x1) * dx + (bz - z1) * dz) / len2));
        const px = x1 + t * dx;
        const pz = z1 + t * dz;
        const dist = Math.hypot(bx - px, bz - pz);
        if (dist < r.width * 0.5 + pad) return true;
      }
    }
    for (const rv of rivers) {
      for (let i = 0; i < rv.points.length - 1; i++) {
        const [x1, z1] = rv.points[i];
        const [x2, z2] = rv.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((bx - x1) * dx + (bz - z1) * dz) / len2));
        const dist = Math.hypot(bx - (x1 + t * dx), bz - (z1 + t * dz));
        if (dist < rv.width * 0.5 + pad + 8) return true;
      }
    }
    return false;
  };

  // Populate city blocks with realistic buildings
  for (let gx = -extent * 0.72; gx <= extent * 0.58; gx += 22) {
    for (let gz = -extent * 0.78; gz <= extent * 0.78; gz += 22) {
      const bx = gx + (rand() - 0.5) * 6;
      const bz = gz + (rand() - 0.5) * 6;
      const w = 9 + rand() * 11;
      const d = 9 + rand() * 11;
      if (tooCloseToRoadOrRiver(bx, bz, w, d)) continue;
      // Keep central spawn clear
      if (Math.hypot(bx, bz) < 20) continue;

      const distFromCenter = Math.hypot(bx, bz);
      const maxH = distFromCenter < 120 ? 24 : 15;
      const h = 5 + rand() * maxH;
      const style = h > 16 ? 'commercial' : h > 10 ? 'apartment' : 'shop';
      buildings.push({
        id: `${region.id}_b_${buildings.length}`,
        x: Number(bx.toFixed(1)),
        z: Number(bz.toFixed(1)),
        w: Number(w.toFixed(1)),
        d: Number(d.toFixed(1)),
        h: Number(h.toFixed(1)),
        rot: 0,
        style
      });
    }
  }

  return { roads, buildings, rivers };
}

function buildBanglaProps(region, roads) {
  const rand = seededRandom(`${region.id}_props`);
  const signNames = [
    'পদ্মা টি স্টল', 'সোনার বাংলা ফার্মেসি', 'ভাই ভাই স্টোর',
    'মেঘনা ইলেকট্রনিক্স', 'রূপসা বস্ত্রালয়', 'ডাকবাংলা হোটেল',
    'নিরাপদ হার্ডওয়্যার', 'সবুজ বাংলা বেকারি', 'মায়ের দোয়া অটো'
  ];
  const props = [];
  let idx = 0;
  for (const r of roads) {
    if (r.kind === 'goli' || r.points.length < 2) continue;
    const [x1, z1] = r.points[0];
    const [x2, z2] = r.points[r.points.length - 1];
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    if (Math.hypot(mx, mz) > 360) continue;
    const side = idx % 2 === 0 ? 1 : -1;
    const offset = r.width * 0.5 + 2.4;
    const kindRoll = rand();
    const propKind = kindRoll < 0.34 ? 'tea_stall' : kindRoll < 0.62 ? 'signboard' : kindRoll < 0.84 ? 'rickshaw_stand' : 'market_stall';
    props.push({
      id: `${region.id}_p_${idx}`,
      kind: propKind,
      x: Number((mx + side * offset * 0.6).toFixed(1)),
      z: Number((mz + side * offset * 0.6).toFixed(1)),
      labelBn: signNames[idx % signNames.length]
    });
    idx++;
    if (props.length >= 42) break;
  }
  return props;
}

function chunkCityData(region, data, source) {
  const chunks = {};
  const getChunk = (x, z) => {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const key = `${cx},${cz}`;
    if (!chunks[key]) {
      chunks[key] = { cx, cz, roads: [], buildings: [], rivers: [], props: [] };
    }
    return chunks[key];
  };

  for (const b of data.buildings) {
    getChunk(b.x, b.z).buildings.push(b);
  }
  for (const r of data.roads) {
    const [x, z] = r.points[0];
    getChunk(x, z).roads.push(r);
  }
  for (const rv of data.rivers) {
    const [x, z] = rv.points[0];
    getChunk(x, z).rivers.push(rv);
  }
  const props = buildBanglaProps(region, data.roads);
  for (const p of props) {
    getChunk(p.x, p.z).props.push(p);
  }

  return {
    regionId: region.id,
    name: region.name,
    nameBn: region.nameBn,
    center: { lat: region.lat, lon: region.lon },
    radius: region.radius,
    compression: region.compression,
    chunkSize: CHUNK_SIZE,
    source,
    attribution: '© OpenStreetMap contributors (ODbL)',
    generatedAt: new Date().toISOString(),
    stats: {
      roads: data.roads.length,
      buildings: data.buildings.length,
      rivers: data.rivers.length,
      props: props.length,
      chunks: Object.keys(chunks).length
    },
    chunks
  };
}

async function processRegion(region, offline = false) {
  let cityData = null;
  let source = 'osm-blueprint-fallback';

  if (!offline) {
    try {
      console.log(`[OSM] Fetching Overpass data for ${region.name} (${region.lat}, ${region.lon}, r=${region.radius}m)...`);
      const osm = await fetchOverpass(region.lat, region.lon, region.radius);
      const parsed = parseOverpassToCity(osm, region);
      if (parsed.roads.length >= 12 && parsed.buildings.length >= 15) {
        cityData = parsed;
        source = 'overpass-api';
        console.log(`[OSM] ${region.name}: ${parsed.roads.length} roads, ${parsed.buildings.length} buildings, ${parsed.rivers.length} rivers.`);
      } else {
        console.log(`[OSM] ${region.name}: sparse Overpass result, blending with city blueprint.`);
      }
    } catch (err) {
      console.log(`[OSM] ${region.name}: Overpass unavailable (${err.message}), using deterministic OSM blueprint.`);
    }
  }

  if (!cityData) {
    cityData = generateAuthenticBlueprint(region);
    // Ensure a river is always present if Overpass didn't include one
  } else if (cityData.rivers.length === 0) {
    const bp = generateAuthenticBlueprint(region);
    cityData.rivers = bp.rivers;
  }

  const output = chunkCityData(region, cityData, source);
  await fs.mkdir(OUT_DIR, { recursive: true });
  const outFile = path.join(OUT_DIR, `${region.id}.json`);
  await fs.writeFile(outFile, JSON.stringify(output), 'utf8');
  console.log(`[OSM] Wrote ${outFile} (${output.stats.chunks} chunks, ${output.stats.buildings} buildings, ${output.stats.roads} roads)`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const regions = JSON.parse(await fs.readFile(REGIONS_PATH, 'utf8'));

  if (args.region && !args.all) {
    const base = regions.find((r) => r.id === args.region) || {
      id: args.region,
      name: args.region,
      nameBn: args.region,
      lat: Number(args.lat) || 22.8156,
      lon: Number(args.lon) || 89.5644,
      radius: Number(args.radius) || 900,
      compression: Number(args.compression) || 0.55,
      riverName: 'Local River'
    };
    const custom = {
      ...base,
      lat: args.lat ? Number(args.lat) : base.lat,
      lon: args.lon ? Number(args.lon) : base.lon,
      radius: args.radius ? Number(args.radius) : base.radius,
      compression: args.compression ? Number(args.compression) : base.compression
    };
    await processRegion(custom, Boolean(args.offline));
    return;
  }

  for (const r of regions) {
    await processRegion(r, Boolean(args.offline));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
