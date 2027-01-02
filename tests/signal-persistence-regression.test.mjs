import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const harnessKey = "__motiveSignalPersistenceTest";
globalThis[harnessKey] = {};

function moduleUrl(source, label) {
  return `data:text/javascript;base64,${Buffer.from(`// ${label}\n${source}`).toString("base64")}`;
}

function isProductionSignalEligible(ev) {
  return (
    !ev.simulation &&
    ev.sourceType !== "DEMO" &&
    ev.sourceType !== "SYNTHETIC" &&
    ev.freshness !== "EXPIRED" &&
    Boolean(ev.provider?.trim()) &&
    ["LIVE", "DELAYED", "DERIVED", "MODEL"].includes(ev.sourceType)
  );
}

async function loadLedgerModule(label) {
  let source = await readFile(
    new URL("../apps/site/src/lib/terminal/market-truth/evidence-ledger.ts", import.meta.url),
    "utf8"
  );
  source = source.replace(/\r\n/g, "\n")
    .replace('import type { MarketEvidence } from "./types";\n', "")
    .replace('import { assertProductionEvidence } from "./types";\n', "")
    .replace('import { filterForProductionSignal } from "./evidence";\n', "")
    .replace(
      'const persistence = import("@/lib/ops/durable")',
      `const persistence = Promise.resolve(globalThis.${harnessKey}.durable)`
    );
  source =
    `const { assertProductionEvidence, filterForProductionSignal } = globalThis.${harnessKey};\n` +
    stripTypeScriptTypes(source);
  return import(moduleUrl(source, label));
}

async function loadDurableModule(label) {
  let source = await readFile(new URL("../apps/site/src/lib/ops/durable.ts", import.meta.url), "utf8");
  source = source.replace(/\r\n/g, "\n")
    .replace('import { prisma } from "@motivefx/database";', `const prisma = globalThis.${harnessKey}.prisma;`)
    .replace('import type { TelemetryEnvelope } from "./telemetry-envelope";\n', "")
    .replace('import type { AuditRecord } from "./audit";\n', "")
    .replace(
      'import { classifyMotiveStance } from "@/lib/terminal/market-truth/signal-confluence";',
      `const classifyMotiveStance = globalThis.${harnessKey}.classifyMotiveStance;`
    );
  return import(moduleUrl(stripTypeScriptTypes(source), label));
}

function installMockDate(t, iso) {
  const RealDate = globalThis.Date;
  let now = RealDate.parse(iso);
  class MockDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(now);
      } else {
        super(...args);
      }
    }

    static now() {
      return now;
    }
  }
  globalThis.Date = MockDate;
  t.after(() => {
    globalThis.Date = RealDate;
  });
  return (nextIso) => {
    now = RealDate.parse(nextIso);
  };
}

function installImmediateTimers(t) {
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ...args) => {
    fn(...args);
    return 0;
  };
  t.after(() => {
    globalThis.setTimeout = realSetTimeout;
  });
}

function evidence(id, overrides = {}) {
  return {
    id,
    value: { price: 100 },
    sourceType: "LIVE",
    provider: "finnhub",
    sourceReference: `ref:${id}`,
    observedAt: "2026-10-04T08:10:00.000Z",
    fetchedAt: "2026-10-04T08:10:01.000Z",
    ageSeconds: 1,
    freshness: "FRESH",
    confidence: 88,
    derived: false,
    simulation: false,
    market: "stocks",
    symbol: "NVDA",
    signalContribution: 12,
    ...overrides,
  };
}

function setupLedgerHarness(persisted) {
  globalThis[harnessKey].assertProductionEvidence = isProductionSignalEligible;
  globalThis[harnessKey].filterForProductionSignal = (items) => items.filter(isProductionSignalEligible);
  globalThis[harnessKey].durable = {
    persistSignalSnapshot: async (row) => {
      persisted.push(row);
    },
  };
}

test("same-question contract references keep distinct identities and cached repeat observations stay single",async(t)=>{
 const persisted=[];setupLedgerHarness(persisted);installMockDate(t,'2027-01-02T00:00:00Z');
 const ledger=await loadLedgerModule('reference-contract-dedupe');
 const input=id=>({symbol:'Same question?',motiveSignal:66,evidenceConfidence:65,observedAt:'2027-01-02T00:00:00Z',evidence:[evidence('ref',{market:'predictions',value:{inputReference:{schemaVersion:'POLYMARKET_REFERENCE_V1',provider:'polymarket_gamma',marketId:id}}})]});
 const first=ledger.recordSignalEvidence(input('123')),second=ledger.recordSignalEvidence(input('456')),repeat=ledger.recordSignalEvidence(input('123'));
 await ledger.flushSignalEvidencePersistence();assert.notEqual(first.ledgerId,second.ledgerId);assert.equal(first.ledgerId,repeat.ledgerId);assert.match(first.ledgerId,/^reference-v1\|polymarket_gamma\|123\|/);assert.equal(persisted.length,2);
});

test("cached source observations retain their original timestamp and persist once", async (t) => {
  const persisted=[];
  setupLedgerHarness(persisted);
  installMockDate(t,"2026-10-13T21:10:00Z");
  const ledger=await loadLedgerModule("source-observation-dedupe");
  const input={symbol:"BTC",motiveSignal:65,evidenceConfidence:50,observedAt:"2026-10-13T21:05:00Z",evidence:[evidence("source-price")]};
  const first=ledger.recordSignalEvidence(input);
  const repeated=ledger.recordSignalEvidence(input);
  await ledger.flushSignalEvidencePersistence();
  assert.equal(first.ledgerId,repeated.ledgerId);
  assert.equal(first.recordedAt,"2026-10-13T21:05:00.000Z");
  assert.equal(persisted.length,1);
});

test("signal ledger keys one logical score state per UTC minute despite evidence jitter", async (t) => {
  const persisted = [];
  setupLedgerHarness(persisted);
  const setNow = installMockDate(t, "2026-10-04T08:10:30.123Z");
  const { flushSignalEvidencePersistence, recordSignalEvidence } = await loadLedgerModule("ledger-dedupe");

  const first = recordSignalEvidence({
    symbol: "nvda",
    motiveSignal: 78,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-a", { value: { price: 100 }, sourceReference: "tick:a" })],
  });
  const jittered = recordSignalEvidence({
    symbol: "NVDA",
    motiveSignal: 78,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-b", { value: { price: 100.2 }, sourceReference: "tick:b" })],
  });

  setNow("2026-10-04T08:11:00.000Z");
  const nextMinute = recordSignalEvidence({
    symbol: "nvda",
    motiveSignal: 78,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-c")],
  });
  const differentScore = recordSignalEvidence({
    symbol: "nvda",
    motiveSignal: 79,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-d")],
  });

  await flushSignalEvidencePersistence();

  assert.equal(first.symbol, "NVDA");
  assert.equal(first.ledgerId, jittered.ledgerId);
  assert.notEqual(first.ledgerId, nextMinute.ledgerId);
  assert.notEqual(nextMinute.ledgerId, differentScore.ledgerId);
  assert.equal(persisted.length, 4);
  assert.equal(persisted[0].ledgerId, persisted[1].ledgerId);
  assert.equal(persisted[0].signalEvidence[0].sourceReference, "tick:a");
  assert.equal(persisted[1].signalEvidence[0].sourceReference, "tick:b");
});

test("signal ledger persists all evidence while filtering production signal evidence", async (t) => {
  const persisted = [];
  setupLedgerHarness(persisted);
  installMockDate(t, "2026-10-04T08:12:00.000Z");
  const { flushSignalEvidencePersistence, recordSignalEvidence } = await loadLedgerModule("ledger-filtering");

  const entry = recordSignalEvidence({
    symbol: "eth",
    motiveSignal: 64,
    evidence: [
      evidence("live", { market: "crypto", symbol: "ETH" }),
      evidence("demo", { sourceType: "DEMO", simulation: true, market: "crypto", symbol: "ETH" }),
      evidence("expired", { freshness: "EXPIRED", market: "crypto", symbol: "ETH" }),
      evidence("missing-provider", { provider: " ", market: "crypto", symbol: "ETH" }),
    ],
  });

  await flushSignalEvidencePersistence();

  assert.deepEqual(entry.signalEvidence.map((ev) => ev.id), ["live"]);
  assert.equal(entry.evidence.length, 4);
  assert.deepEqual(persisted[0].signalEvidence.map((ev) => ev.id), ["live"]);
  assert.equal(persisted[0].evidence.length, 4);
});

test("durable signal persistence upserts snapshots and deterministic outcomes", async () => {
  const snapshotUpserts = [];
  const dnaUpserts = [];
  const outcomeUpserts = [];
  globalThis[harnessKey].classifyMotiveStance = (score) => (score >= 60 ? "BULLISH" : "BEARISH");
  globalThis[harnessKey].prisma = {
    signalSnapshot: {
      upsert: async (args) => {
        snapshotUpserts.push(args);
        return { id: "snapshot-42" };
      },
    },
    marketDnaSnapshot: { upsert: async (args) => { dnaUpserts.push(args); } },
    signalOutcome: {
      createMany: async (args) => {
        outcomeUpserts.push(args);
      },
    },
  };
  const { persistSignalSnapshot } = await loadDurableModule("durable-upsert");

  const input = {
    ledgerId: "NVDA-29859530-abc123",
    symbol: "NVDA",
    motiveSignal: 78,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-a")],
    signalEvidence: [evidence("price-a", { market: "stocks", sourceReference: "tick:a" })],
    recordedAt: "2026-10-04T08:10:30.123Z",
  };
  await persistSignalSnapshot(input);
  await persistSignalSnapshot({
    ...input,
    evidence: [evidence("price-b")],
    signalEvidence: [evidence("price-b", { market: "stocks", sourceReference: "tick:b" })],
  });

  assert.equal(snapshotUpserts.length, 2);
  assert.deepEqual(snapshotUpserts.map((args) => args.where), [{ ledgerId: input.ledgerId }, { ledgerId: input.ledgerId }]);
  assert.equal(snapshotUpserts[0].create.ledgerId, input.ledgerId);
  assert.equal(snapshotUpserts[1].update.evidenceJson, JSON.stringify([evidence("price-b")]));
  assert.equal(snapshotUpserts[1].update.signalEvidenceJson, JSON.stringify([evidence("price-b", { market: "stocks", sourceReference: "tick:b" })]));
  assert.equal(dnaUpserts.length, 2);
  const dnaId = `market-dna:${input.ledgerId}`;
  assert.deepEqual(dnaUpserts.map((args) => args.where), [{ id: dnaId }, { id: dnaId }]);
  assert.equal(dnaUpserts[0].create.id, dnaId);
  assert.equal(dnaUpserts[0].create.recordedAt.toISOString(), input.recordedAt);
  assert.equal(dnaUpserts[1].update.recordedAt.toISOString(), input.recordedAt);
  assert.equal(outcomeUpserts.length, 2);
  assert.equal(outcomeUpserts[0].data[0].id, "signal-outcome:snapshot-42:30:MARKET_OUTCOME_V4");
  assert.equal(outcomeUpserts[0].data[0].snapshotId, "snapshot-42");
  assert.equal(outcomeUpserts[0].data[0].symbol, "NVDA");
  assert.match(outcomeUpserts[0].data[0].notes, /^SOURCE_META:/);
  assert.equal(outcomeUpserts[1].skipDuplicates, true);
});

test("durable signal persistence retries transient pool failures before seeding one outcome", async (t) => {
  installImmediateTimers(t);
  let snapshotAttempts = 0;
  const outcomeUpserts = [];
  globalThis[harnessKey].classifyMotiveStance = () => "BULLISH";
  globalThis[harnessKey].prisma = {
    signalSnapshot: {
      upsert: async () => {
        snapshotAttempts += 1;
        if (snapshotAttempts === 1) {
          throw Object.assign(new Error("pool closed"), { code: "P2024" });
        }
        return { id: "snapshot-retry" };
      },
    },
    marketDnaSnapshot: { upsert: async () => {} },
    signalOutcome: {
      createMany: async (args) => {
        outcomeUpserts.push(args);
      },
    },
  };
  const { persistSignalSnapshot } = await loadDurableModule("durable-retry");

  await persistSignalSnapshot({
    ledgerId: "NVDA-29859530-retry",
    symbol: "NVDA",
    motiveSignal: 78,
    engineVersion: "TEST_ENGINE",
    evidence: [evidence("price-a")],
    signalEvidence: [evidence("price-a")],
    recordedAt: "2026-10-04T08:10:30.123Z",
  });

  assert.equal(snapshotAttempts, 2);
  assert.equal(outcomeUpserts.length, 1);
  assert.equal(outcomeUpserts[0].data[0].id, "signal-outcome:snapshot-retry:30:MARKET_OUTCOME_V4");
});

test("three concurrent 38-asset DNA batches retain one row per state and observation minute", async (t) => {
  const persisted = new Map();
  const attempts = [];
  globalThis[harnessKey].prisma = {
    marketDnaSnapshot: { createMany: async (args) => {
      attempts.push(args);
      await Promise.resolve();
      assert.equal(args.skipDuplicates, true);
      for (const row of args.data) if (!persisted.has(row.id)) persisted.set(row.id, row);
    } },
  };
  const setNow = installMockDate(t, "2026-12-30T19:00:10.000Z");
  const { persistDnaProfiles } = await loadDurableModule("dna-concurrent-38-assets");
  const profiles = Array.from({ length: 38 }, (_, index) => ({
    asset: `QA_${index}`, version: "QA_RECORDED_VERSION", primaryDrivers: ["QA"],
    negativeSensitivities: [], currentRegime: "QA", confidence: 65, signal: 60,
  }));
  await Promise.all([persistDnaProfiles(profiles), persistDnaProfiles(profiles), persistDnaProfiles(profiles)]);
  assert.equal(attempts.length, 3);
  assert.equal(persisted.size, 38);
  assert.equal(new Set([...persisted.values()].map(row => row.asset)).size, 38);
  await persistDnaProfiles([{ ...profiles[0], signal: 61 }]);
  assert.equal(persisted.size, 39);
  setNow("2026-12-30T19:01:10.000Z");
  await persistDnaProfiles(profiles);
  assert.equal(persisted.size, 77);
  assert.equal(profiles[0].signal, 60);
});

test("bulk MarketDNA retries are idempotent while fresh or changed profiles remain distinct", async (t) => {
  const writes = [];
  globalThis[harnessKey].prisma = {
    marketDnaSnapshot: { createMany: async (args) => { writes.push(args); } },
  };
  const setNow = installMockDate(t, "2026-11-03T01:45:24.000Z");
  const { persistDnaProfiles } = await loadDurableModule("dna-bulk-retry-identity");
  const profile = {
    asset: "BTC",
    version: "MOTIVE_SIGNAL_V4",
    primaryDrivers: ["PRICE"],
    negativeSensitivities: [],
    currentRegime: "BULLISH",
    confidence: 78,
    signal: 71,
  };

  await persistDnaProfiles([profile]);
  setNow("2026-11-03T01:45:27.000Z");
  await persistDnaProfiles([profile]); // same retry minute, exactly same state
  await persistDnaProfiles([{ ...profile, confidence: 79 }]); // real new state
  setNow("2026-11-03T01:46:00.000Z");
  await persistDnaProfiles([profile]); // next observation minute

  assert.equal(writes.length, 4);
  for (const write of writes) {
    assert.equal(write.skipDuplicates, true);
    assert.equal(write.data.length, 1);
    assert.match(write.data[0].id, /^market-dna-bulk:/);
  }
  assert.equal(writes[0].data[0].id, writes[1].data[0].id);
  assert.notEqual(writes[1].data[0].id, writes[2].data[0].id);
  assert.notEqual(writes[1].data[0].id, writes[3].data[0].id);
  assert.equal(writes[0].data[0].recordedAt.toISOString(), "2026-11-03T01:45:24.000Z");
});
