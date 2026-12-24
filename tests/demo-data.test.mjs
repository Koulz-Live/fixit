// Run with: node --test tests/demo-data.test.mjs
// Checks that the demo mode data set is complete and that its finance, job and impact figures agree.
import assert from "node:assert/strict";
import test from "node:test";
import { RATES, buildDemo, impactFacts, managementAccounts, priceBand } from "../src/demo/data.ts";
import { buckets, compareKey, emptyMonth, likeForLike, shares, summarise } from "../src/impact.ts";

const sum = (list) => list.reduce((a, b) => a + b, 0);
// The demo is rebuilt from today's date, so check several days, including a month and a year boundary.
for (const day of ["2026-12-24", "2026-12-29", "2026-12-31", "2027-01-01", "2027-02-28", "2027-05-17"]) test(`demo data on ${day}`, () => {
  const now = new Date(`${day}T09:30:00`), demo = buildDemo(now), facts = impactFacts(demo, now), done = demo.jobs.filter((j) => j.status === "completed"), recent = done.filter((j) => j.completedAt.slice(0, 10) >= demo.periodStart);
  const accounts = managementAccounts(demo, demo.periodStart, day), code = (book, n) => book.accounts.find((x) => x.code === n)?.balanceMinor ?? 0;

  assert.equal(demo.users.length, 20); assert.equal(demo.artisans.length, 50);
  assert.equal(new Set(demo.artisans.map((a) => a.name)).size, 50);
  for (const person of [...demo.users, ...demo.artisans]) assert.match(person.email, /@example\.com$/);
  const kitchenOrRepair = done.filter((j) => j.kind !== "suit").length;
  assert.ok(kitchenOrRepair / done.length > 0.95, "focus is kitchens and repairs");

  for (const e of demo.journal) { assert.equal(sum(e.lines.map((l) => l.debit)), sum(e.lines.map((l) => l.credit)), `${e.description} balances`); assert.ok(e.date <= day, "nothing is posted in the future"); }
  const s = accounts.summary;
  for (const a of accounts.accounts.filter((x) => ["revenue", "expense"].includes(x.type))) assert.equal(a.balanceMinor % 100, 0, `${a.name} is whole rand, so the income statement adds up on screen`);
  assert.equal(s.assetsMinor - s.liabilitiesMinor, s.equityMinor + s.profitMinor, "balance sheet balances");
  assert.ok(code(accounts, "1000") > 0, "bank is not overdrawn");
  assert.equal(sum(accounts.monthly.map((m) => m.revenueMinor)), s.revenueMinor); assert.equal(accounts.monthly.length, 12);
  assert.ok(accounts.monthly.slice(0, 11).every((m) => m.revenueMinor > 0 && m.expensesMinor > 0));
  assert.ok(recent.length > 40, "a year of recent jobs");

  // Impact: every year, quarter and month agrees with Finance, and the parts add up to the whole.
  const years = buckets(facts, "year"), everything = summarise(facts, facts.months.map((m) => m.month));
  assert.ok(years.length >= 3, "at least three years to compare");
  assert.equal(everything.jobs, done.length); assert.equal(everything.artisans, 50);
  for (const view of ["year", "quarter", "month"]) {
    const periods = buckets(facts, view), parts = periods.map((p) => summarise(facts, p.months));
    for (const key of ["jobs", "workDays", "localSpend", "materials", "artisanPay", "customerValue"]) assert.equal(sum(parts.map((p) => p[key])), everything[key], `${view}s add up: ${key}`);
    periods.forEach((period, i) => {
      const last = period.months.at(-1), end = new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5)), 0)).toISOString().slice(0, 10), book = managementAccounts(demo, `${period.months[0]}-01`, end), x = parts[i];
      assert.equal(x.materials, code(book, "5000"), `${period.label}: materials agree with Finance`);
      assert.equal(x.artisanPay, code(book, "5200"), `${period.label}: artisan pay agrees with Finance`);
      assert.equal(x.customerValue, book.summary.revenueMinor, `${period.label}: revenue agrees with Finance`);
      assert.equal(x.localSpend + x.overseas, x.materials + x.artisanPay, `${period.label}: spend is all accounted for`);
      assert.equal(x.eme + x.qse + x.large, x.localSpend);
      // What a reader can add up on the page: whole rand, named job types, and percentages that reach 100.
      assert.equal(x.jobs, x.installations + x.repairs + x.otherJobs);
      for (const value of [x.materials, x.artisanPay, x.localSpend, x.overseas, ...Object.values(x.provinces)]) assert.equal(value % 100, 0, `${period.label}: whole rand`);
      assert.equal(x.workDays * 2 % 1, 0, `${period.label}: work-days are whole or half days`);
      if (x.localSpend) { const [eme, qse, large] = shares([x.eme, x.qse, x.large]); assert.equal(eme + qse + large, 100); assert.equal(eme + qse, Math.round(x.smallShare), `${period.label}: the bar agrees with the small business tile`); }
      assert.ok(x.verified <= x.artisans && x.traineesPassed <= x.trainees);
      if (!period.unfinished) assert.ok(x.jobs > 0, `${period.label} has jobs`);
    });
  }
  const full = years.filter((y) => !y.unfinished).map((y) => summarise(facts, y.months));
  assert.ok(full.every((y, i) => !i || y.localContent > full[i - 1].localContent), "local content rises each finished year");
  assert.equal(facts.isSample, true);

  for (const j of done.filter((x) => x.kind === "installation")) assert.equal(j.artisanPayMinor, RATES.installPerKitchen, "installer rate is fixed per kitchen");
});

test("installation is one fixed amount for any kitchen, and repairs stay per unit", () => {
  for (const [start, tier, wall, units] of [["new_install", "budget", 3, null], ["new_install", "premium", 12, null], ["units_bought", undefined, 4.2, 9]]) { const b = priceBand(start, tier, wall, units); assert.equal(b.installLow, 500_000); assert.equal(b.installHigh, 500_000); }
  assert.deepEqual([priceBand("new_install", "budget", 3, null).totalLow, priceBand("new_install", "budget", 3, null).totalHigh], [1_750_000, 2_350_000]);
  assert.deepEqual([priceBand("repair", undefined, null, 4).installLow, priceBand("repair", undefined, null, 4).installHigh], [250_000, 400_000]);
});

test("periods: gaps show as empty, and comparisons use the right earlier period", () => {
  const facts = { isSample: false, today: "2027-05-17", recorded: {}, months: [{ ...emptyMonth("2026-02"), repairs: 1, artisanPay: 250_000, spendByProvince: { Gauteng: 250_000 } }] };
  assert.equal(buckets(facts, "month").length, 16); assert.deepEqual(buckets(facts, "year").map((b) => b.key), ["2026", "2027"]); assert.deepEqual(buckets(facts, "quarter").map((b) => b.key), ["2026-Q1", "2026-Q2", "2026-Q3", "2026-Q4", "2027-Q1", "2027-Q2"]);
  assert.deepEqual([compareKey("2027", "year", "previous"), compareKey("2027-Q1", "quarter", "previous"), compareKey("2027-Q1", "quarter", "lastYear"), compareKey("2027-01", "month", "previous"), compareKey("2027-01", "month", "lastYear")], ["2026", "2026-Q4", "2026-Q1", "2026-12", "2026-01"]);
  const none = summarise(facts, ["2026-03"]); assert.equal(none.localContent, null); assert.equal(none.localShare, null); assert.equal(none.jobs, 0);
  const [y26, y27] = buckets(facts, "year"); assert.deepEqual(likeForLike(y27, y26, "year").months, ["2026-02", "2026-03", "2026-04", "2026-05"]); assert.equal(likeForLike(y27, y26, "year").label, "Feb to May 2026");
  assert.deepEqual(buckets({ ...facts, months: [] }, "quarter").map((b) => b.key), ["2027-Q2"]);
});
