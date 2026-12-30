import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

const state = { row: null, rows: [], unavailable: false, saved: 0, strict: false, upserts: [], prefs: {} };
const db = {
  userPortfolio: {
    findUnique: async () => state.row,
    findMany: async () => state.rows,
    upsert: async (args) => {
      state.upserts.push(args);
      state.row = { holdingsJson: args.update?.holdingsJson ?? args.create?.holdingsJson };
      return state.row;
    },
  },
};
globalThis.__portfolioSafetyDb = db;
globalThis.__portfolioSafetyPrefs = {
  getIntelPrefs: async (_id, options = {}) => {
    state.strict = options.strict === true;
    if (state.unavailable) throw new Error("preference read timed out");
    return state.prefs;
  },
  saveIntelPrefs: async (_id, prefs) => { state.saved++; state.prefs = prefs; },
};

let source = await readFile(new URL("../apps/site/src/lib/terminal/portfolio.ts", import.meta.url), "utf8");
source = source
  .replace('import { prisma } from "@motivefx/database";', "const prisma = globalThis.__portfolioSafetyDb;")
  .replace('import { getIntelPrefs, saveIntelPrefs } from "@/lib/terminal/intel-prefs";', "const { getIntelPrefs, saveIntelPrefs } = globalThis.__portfolioSafetyPrefs;");
const code = stripTypeScriptTypes(source);
const { loadPortfolio, countAllHoldings, portfolioSnapshot, listPortfolioBooks, createPortfolioBook, switchPortfolioBook } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

function reset() {
  state.row = null;
  state.rows = [];
  state.unavailable = false;
  state.saved = 0;
  state.strict = false;
  state.upserts = [];
  state.prefs = {};
}

test("absent portfolio is legitimately empty; stored array is preserved", async () => {
  reset();
  assert.deepEqual(await loadPortfolio("u", "crypto"), []);
  state.row = { holdingsJson: '[{"symbol":"BTC","shares":2}]' };
  assert.deepEqual(await loadPortfolio("u", "crypto"), [{ symbol: "BTC", shares: 2 }]);
});

test("unreadable existing portfolio never becomes empty", async () => {
  reset();
  for (const raw of ["not-json", "{}", "null", '"empty"']) {
    state.row = { holdingsJson: raw };
    await assert.rejects(loadPortfolio("u", "crypto"), /Saved portfolio is unavailable/);
  }
});

test("tracked holding count does not silently hide unreadable records", async () => {
  reset();
  state.rows = [{ module: "crypto", holdingsJson: "not-json" }];
  await assert.rejects(countAllHoldings("u"), /Saved portfolio is unavailable/);
  await assert.rejects(portfolioSnapshot("u"), /Saved portfolio is unavailable/);
});

test("portfolio book defaults must not be saved when prefs are unavailable", async () => {
  reset();
  state.unavailable = true;
  await assert.rejects(listPortfolioBooks("u", "crypto"), /preference read timed out/);
  assert.equal(state.strict, true);
  assert.equal(state.saved, 0);
});

function seedBooks() {
  state.prefs = {
    portfolioBooks: {
      crypto: {
        activeId: "primary",
        books: [
          { id: "primary", name: "Primary", holdings: [{ symbol: "BTC", amount: 1 }], updatedAt: "2026-10-20T00:00:00.000Z" },
          { id: "secondary", name: "Secondary", holdings: [{ symbol: "ETH", amount: 2 }], updatedAt: "2026-10-20T00:00:00.000Z" },
        ],
      },
    },
    interests: ["semiconductors"],
  };
}

const bookActions = {
  create: () => createPortfolioBook("u", "crypto", "Growth"),
  switch: () => switchPortfolioBook("u", "crypto", "secondary"),
  sameBook: () => switchPortfolioBook("u", "crypto", "primary"),
};

for (const [name, action] of Object.entries(bookActions)) {
  test(`${name} never overwrites unreadable holdings or existing books`, async () => {
    for (const raw of ["not-json", "{}", "null", '"empty"']) {
      reset();
      seedBooks();
      state.row = { holdingsJson: raw };
      const original = structuredClone({ row: state.row, prefs: state.prefs });
      await assert.rejects(action(), /Saved portfolio is unavailable/);
      assert.equal(state.saved, 0);
      assert.deepEqual(state.upserts, []);
      assert.deepEqual({ row: state.row, prefs: state.prefs }, original);
    }
  });

  test(`${name} never writes when preferences cannot be read`, async () => {
    reset();
    seedBooks();
    state.row = { holdingsJson: '[{"symbol":"BTC","amount":3}]' };
    state.unavailable = true;
    const original = structuredClone({ row: state.row, prefs: state.prefs });
    await assert.rejects(action(), /preference read timed out/);
    assert.equal(state.strict, true);
    assert.equal(state.saved, 0);
    assert.deepEqual(state.upserts, []);
    assert.deepEqual({ row: state.row, prefs: state.prefs }, original);
  });
}

test("valid book creation and switching still write and preserve the previous ledger", async () => {
  reset();
  seedBooks();
  const current = [{ symbol: "BTC", amount: 3 }];
  state.row = { holdingsJson: JSON.stringify(current) };
  const created = await createPortfolioBook("u", "crypto", "Growth");
  assert.equal(created.books.length, 3);
  assert.equal(created.books.at(-1).name, "Growth");
  assert.deepEqual(created.books[0].holdings, current);
  assert.equal(state.saved, 1);
  assert.equal(state.upserts.length, 1);
  assert.deepEqual(JSON.parse(state.row.holdingsJson), []);
  const switched = await switchPortfolioBook("u", "crypto", "secondary");
  assert.equal(switched.activeId, "secondary");
  assert.equal(state.saved, 2);
  assert.equal(state.upserts.length, 2);
  assert.deepEqual(JSON.parse(state.row.holdingsJson), [{ symbol: "ETH", amount: 2 }]);
  assert.deepEqual(state.prefs.interests, ["semiconductors"]);
});
