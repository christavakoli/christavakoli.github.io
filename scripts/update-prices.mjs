#!/usr/bin/env node
/**
 * Daily silver-price updater for the coin shop.
 *
 * coins-data.js FORMAT (repo root, next to forsale.html) — as generated
 * from Him_export_priced.xlsx, one coin per line:
 *
 *   window.COIN_META = {"spotCAD": 59.3, "updated": "2026-12-22", "currency": "CAD"};
 *   window.COINS = [
 *     {"id": "...", "weightG": 23.33, "fineness": 0.8,
 *      "meltBased": true,  "marketRef": null, "price": 45, ...},
 *     {"id": "...", "weightG": 26.73, "fineness": 0.9,
 *      "meltBased": false, "marketRef": 99,   "price": 99, ...},
 *   ];
 *
 * - `price` is the rounded ask in CAD shown on the site.
 * - Melt-based coins (marketRef null/absent): price = melt + 25%, rounded up.
 * - Market-reference coins (marketRef set): price = max(marketRef, melt+25% floor),
 *   rounded up the same way. The market reference itself never moves with spot.
 * - Rounding: up to nearest C$0.50 under C$20, nearest C$1 at/over C$20.
 *
 * The file is loaded by evaluating it in a vm sandbox and rewritten in the
 * SAME format it was generated in (window.COIN_META / window.COINS, one
 * coin per line), so daily commits produce small, readable diffs. All
 * existing fields on COIN_META and on every coin object are preserved;
 * only `price`, COIN_META.spotCAD/spotUSD/usdCad/updated change.
 *
 * Behaviour:
 * - Fetches silver spot (USD/oz) and USD->CAD from free, no-key endpoints,
 *   each with a fallback. If every endpoint for either value fails or
 *   returns implausible data, exits non-zero and writes nothing.
 * - If spotCAD moved < 1% vs COIN_META.spotCAD, exits 0 and writes nothing
 *   (no noise commits). Override with --force / FORCE=1 (workflow_dispatch).
 * - --dry-run / DRY_RUN=1: compute and print, write nothing.
 * - COINS_DATA_PATH env var overrides the data file location (for testing).
 * - SPOT_CAD_OVERRIDE env var skips fetching and uses that CAD/oz spot
 *   (for testing / manual runs).
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const TROY_OZ_G = 31.1034768;
const MELT_MARKUP = 1.25;
const MIN_MOVE = 0.01; // 1%

const args = new Set(process.argv.slice(2));
const FORCE = args.has('--force') || process.env.FORCE === '1';
const DRY_RUN = args.has('--dry-run') || process.env.DRY_RUN === '1';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const dataPath = process.env.COINS_DATA_PATH
  ? resolve(process.env.COINS_DATA_PATH)
  : join(scriptDir, '..', 'coins-data.js');

/* ---------------- fetching (free, no API key) ---------------- */

async function fetchJson(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'christavakoli-coin-shop price updater', Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

function plausible(value, lo, hi, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < lo || n > hi) {
    throw new Error(`${label}: implausible value ${value}`);
  }
  return n;
}

// Silver spot, USD per troy ounce. Primary + fallback, both keyless.
const SILVER_SOURCES = [
  {
    name: 'gold-api.com',
    url: 'https://api.gold-api.com/price/XAG',
    pick: (j) => j.price,
  },
  {
    name: 'goldprice.org',
    url: 'https://data-asg.goldprice.org/dbXRates/USD',
    pick: (j) => j.items?.[0]?.xagPrice,
  },
];

// USD -> CAD exchange rate. Primary + fallback, both keyless.
const FX_SOURCES = [
  {
    name: 'open.er-api.com',
    url: 'https://open.er-api.com/v6/latest/USD',
    pick: (j) => j.rates?.CAD,
  },
  {
    name: 'frankfurter.app (ECB)',
    url: 'https://api.frankfurter.app/latest?from=USD&to=CAD',
    pick: (j) => j.rates?.CAD,
  },
];

async function fetchFirst(sources, lo, hi, label) {
  const errors = [];
  for (const src of sources) {
    try {
      const json = await fetchJson(src.url);
      const value = plausible(src.pick(json), lo, hi, label);
      console.log(`${label}: ${value} (via ${src.name})`);
      return value;
    } catch (err) {
      errors.push(`${src.name}: ${err.message}`);
      console.warn(`${label}: ${src.name} failed (${err.message})`);
    }
  }
  throw new Error(`All ${label} endpoints failed: ${errors.join('; ')}`);
}

/* ---------------- coins-data.js load / save ---------------- */

function loadData(path) {
  if (!existsSync(path)) throw new Error(`Data file not found: ${path}`);
  const code = readFileSync(path, 'utf8');
  const sandbox = { console, window: {}, module: { exports: {} }, exports: {} };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  // Capture top-level const/let declarations, which don't attach to the global.
  vm.runInContext(
    `${code}\n;globalThis.__COIN_META = typeof COIN_META !== 'undefined' ? COIN_META : undefined;` +
      `\n;globalThis.__COINS = typeof COINS !== 'undefined' ? COINS : undefined;`,
    sandbox,
    { filename: 'coins-data.js' },
  );
  const meta = sandbox.__COIN_META ?? sandbox.window.COIN_META ?? sandbox.module.exports.COIN_META;
  const coins = sandbox.__COINS ?? sandbox.window.COINS ?? sandbox.module.exports.COINS;
  if (!meta || typeof meta !== 'object') throw new Error('COIN_META not found in coins-data.js');
  if (!Array.isArray(coins)) throw new Error('COINS array not found in coins-data.js');
  return { meta, coins, code };
}

function fmtPrice(n) {
  // Match generated format: 99.0 / 3.5 (one decimal for whole/half dollars)
  return Number.isInteger(n * 2) ? n.toFixed(1) : String(n);
}

function saveData(path, meta, coins, originalCode) {
  // Surgical rewrite: touch only the COIN_META line and changed `price`
  // values, leaving every other byte (header, spacing, field order,
  // one-coin-per-line layout) exactly as generated. Daily diffs stay tiny.
  let out = originalCode;
  const metaJson = '{' + Object.entries(meta)
    .map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ') + '}';
  if (/^window\.COIN_META = .*;$/m.test(out)) {
    out = out.replace(/^window\.COIN_META = .*;$/m, `window.COIN_META = ${metaJson};`);
  } else if (/^const COIN_META = .*;$/m.test(out)) {
    out = out.replace(/^const COIN_META = .*;$/m, `const COIN_META = ${metaJson};`);
  } else {
    throw new Error('COIN_META line not found; refusing to rewrite coins-data.js');
  }
  for (const coin of coins) {
    const id = coin.id ?? coin.slug;
    if (!id) continue;
    const lines = out.split('\n');
    const i = lines.findIndex((l) => l.includes(`"id": ${JSON.stringify(id)}`) || l.includes(`"slug": ${JSON.stringify(id)}`));
    if (i === -1) throw new Error(`Coin line not found for ${id}; refusing to rewrite`);
    lines[i] = lines[i].replace(/"price": [0-9.]+/, `"price": ${fmtPrice(coin.price)}`);
    out = lines.join('\n');
  }
  writeFileSync(path, out);
}

/* ---------------- pricing ---------------- */

function roundAsk(raw) {
  return raw < 20 ? Math.ceil(raw * 2) / 2 : Math.ceil(raw);
}

function meltFloor(coin, spotCAD) {
  const weightG = Number(coin.weightG);
  const fineness = Number(coin.fineness);
  if (!Number.isFinite(weightG) || !Number.isFinite(fineness) || weightG <= 0 || fineness <= 0) {
    return null;
  }
  return (weightG * fineness * spotCAD) / TROY_OZ_G * MELT_MARKUP;
}

/* ---------------- main ---------------- */

async function main() {
  const { meta, coins, code } = loadData(dataPath);
  const oldSpotCAD = Number(meta.spotCAD);

  const override = Number(process.env.SPOT_CAD_OVERRIDE);
  let spotUSD = null;
  let usdCad = null;
  let spotCAD;
  if (Number.isFinite(override) && override > 0) {
    spotCAD = override;
    console.log(`Using SPOT_CAD_OVERRIDE=${override} (fetch skipped)`);
  } else {
    spotUSD = await fetchFirst(SILVER_SOURCES, 5, 500, 'Silver spot USD/oz');
    usdCad = await fetchFirst(FX_SOURCES, 0.8, 2.5, 'USD->CAD');
    spotCAD = spotUSD * usdCad;
  }
  console.log(`Spot CAD/oz: ${spotCAD.toFixed(2)} (was ${Number.isFinite(oldSpotCAD) ? oldSpotCAD.toFixed(2) : 'unknown'})`);

  if (!FORCE && Number.isFinite(oldSpotCAD) && oldSpotCAD > 0) {
    const move = Math.abs(spotCAD - oldSpotCAD) / oldSpotCAD;
    if (move < MIN_MOVE) {
      console.log(`Move ${(move * 100).toFixed(2)}% < 1% — no change, nothing to commit.`);
      return;
    }
    console.log(`Move ${(move * 100).toFixed(2)}% >= 1% — repricing.`);
  }

  let changed = 0;
  let skipped = 0;
  for (const coin of coins) {
    const floor = meltFloor(coin, spotCAD);
    if (floor === null) {
      skipped++;
      console.warn(`Skipping ${coin.id ?? coin.slug ?? coin.name ?? '(unnamed)'}: missing weightG/fineness`);
      continue;
    }
    const marketRef = coin.marketRef === null || coin.marketRef === undefined
      ? null
      : Number(coin.marketRef);
    const raw = coin.meltBased === false && marketRef !== null && Number.isFinite(marketRef)
      ? Math.max(marketRef, floor)
      : floor;
    const newPrice = roundAsk(raw);
    if (newPrice !== coin.price) {
      console.log(`${coin.id ?? coin.slug ?? coin.name}: C$${coin.price} -> C$${newPrice}`);
      coin.price = newPrice;
      changed++;
    }
  }

  meta.spotCAD = Math.round(spotCAD * 100) / 100;
  if (spotUSD !== null) meta.spotUSD = Math.round(spotUSD * 100) / 100;
  if (usdCad !== null) meta.usdCad = Math.round(usdCad * 10000) / 10000;
  meta.updated = new Date().toISOString().slice(0, 10);

  console.log(`${changed} price(s) changed, ${skipped} skipped, ${coins.length} coins total.`);
  if (DRY_RUN) {
    console.log('Dry run — not writing', dataPath);
    return;
  }
  saveData(dataPath, meta, coins, code);
  console.log('Wrote', dataPath);
}

main().catch((err) => {
  console.error('update-prices failed, no changes written:', err.message);
  process.exit(1);
});
