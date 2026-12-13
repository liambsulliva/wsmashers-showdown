import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { parseRules, watchRules } from "./rules.mts";
const raw = readFileSync("live/rules.json", "utf8");
const data = JSON.parse(raw);
test("rejects unsupported fields, conflicts and unknown values", () => {
  for (const patch of [
    { path: "x" },
    { constructor: "x" },
    { allowed: ["unknown"] },
    { allowed: ["TOXTRICITY/GMAX"] },
    { banned: [data.allowed[0]] },
    { allowed: [] },
    { bannedItems: ["unexpected"] },
    { bannedAbilities: [{}] },
    { bannedMoves: ["Hidden Power", "Hidden Power"] },
  ])
    assert.throws(() => parseRules(JSON.stringify({ ...data, ...patch })));
  for (const input of [
    '{"allowed":[],' + raw.slice(1),
    '{"__proto__":{},' + raw.slice(1),
    " ".repeat(131073),
    "{",
  ])
    assert.throws(() => parseRules(input));
});
test("swaps rules, preserves snapshots and restores the previous revision", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "rules-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, "live"),
    file = join(dir, "rules.json");
  mkdirSync(dir);
  writeFileSync(file, raw);
  let failures = 0;
  const store = watchRules(dir, () => failures++);
  t.after(store.stop);
  const first = store.snapshot();
  assert(first.permits("ORICORIO/PAU"));
  assert(first.permits("AUDINO/MEGA"));
  assert(!first.permits("AUDINO"));
  assert(!first.permits("KANGASKHAN/MEGA"));
  const publish = (input: string) =>
    spawnSync(process.execPath, [resolve("publish.mts")], { cwd, input })
      .status;
  assert.equal(
    publish(JSON.stringify({ ...data, allowed: [...data.allowed, "AUDINO"] })),
    0,
  );
  store.refresh();
  assert(store.snapshot().permits("AUDINO"));
  assert(!first.permits("AUDINO"));
  assert.notEqual(publish("{}"), 0);
  assert.equal(
    publish(
      readFileSync(join(cwd, "history", first.revision + ".json"), "utf8"),
    ),
    0,
  );
  store.refresh();
  assert.equal(store.snapshot().revision, first.revision);
  writeFileSync(file, "{");
  store.refresh();
  assert.equal(failures, 1);
  assert.equal(store.snapshot().revision, first.revision);
  rmSync(file);
  symlinkSync(resolve("live/rules.json"), file);
  assert.throws(() => watchRules(dir, () => {}));
});

test("accepts every preset while keeping categories separate", () => {
  const choices = JSON.parse(readFileSync("choices.json", "utf8"));
  const all = parseRules(JSON.stringify({ ...data, ...choices }));
  assert.ok(all.bannedMoves.includes("Earthquake"));
  assert.ok(all.bannedAbilities.includes("Intimidate"));
  assert.ok(all.bannedItems.includes("Leftovers"));
  assert.throws(() => parseRules(JSON.stringify({ ...data, bannedItems: ["Earthquake"] })));
});
