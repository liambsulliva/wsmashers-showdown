import choices from "./choices.json" with { type: "json" };
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import baseline from "./woodson-smashers.json" with { type: "json" };
import catalog from "./catalog.json" with { type: "json" };

const species = new Set(catalog);
const limit = 131072;
const read = (directory: string) => {
  const fd = openSync(
    join(directory, "rules.json"),
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit || stat.nlink !== 1)
      throw Error("Invalid rules file");
    const buffer = Buffer.alloc(limit + 1);
    let size = 0;
    while (size <= limit) {
      const count = readSync(fd, buffer, size, buffer.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== stat.size || size > limit)
      throw Error("Rules changed during read");
    return new TextDecoder("utf8", { fatal: true }).decode(
      buffer.subarray(0, size),
    );
  } finally {
    closeSync(fd);
  }
};

const list = (value: unknown, valid: (entry: string) => boolean) => {
  if (
    !Array.isArray(value) ||
    value.length > species.size ||
    !value.every((entry) => typeof entry === "string" && valid(entry)) ||
    new Set(value).size !== value.length
  )
    throw Error("Invalid rule list");
  return Object.freeze(value as string[]);
};

export const known = (entry: string) =>
  species.has(entry) && !entry.split("/")[1]?.endsWith("GMAX");

export const parseRules = (raw: string) => {
  if (Buffer.byteLength(raw) > limit) throw Error("Rules exceed 128 KiB");
  const data = JSON.parse(raw);
  if (
    !data ||
    Object.keys(data).sort().join("|") !==
      "allowed|banned|bannedAbilities|bannedItems|bannedMoves"
  )
    throw Error("Unexpected rules fields");
  const fields = Object.keys(data);
  if (fields.length !== 5 || (raw.match(/:/g) ?? []).length !== 5)
    throw Error("Duplicate or nested fields");
  const allowed = list(data.allowed, known);
  const banned = list(data.banned, known);
  if (!allowed.length || banned.some((entry) => allowed.includes(entry)))
    throw Error("Conflicting eligibility");
  const enabled = new Set(allowed);
  for (const form of baseline.eligibility.sharedFormExceptions) {
    if (enabled.has(form.split("/")[0]) && !banned.includes(form))
      enabled.add(form);
  }
  return Object.freeze({
    revision: createHash("sha256").update(raw).digest("hex"),
    allowed,
    banned,
    bannedAbilities: list(data.bannedAbilities, (entry) =>
      choices.bannedAbilities.includes(entry),
    ),
    bannedItems: list(data.bannedItems, (entry) =>
      choices.bannedItems.includes(entry),
    ),
    bannedMoves: list(data.bannedMoves, (entry) =>
      choices.bannedMoves.includes(entry),
    ),
    permits: (entry: string) => enabled.has(entry),
  });
};

export const watchRules = (
  directory: string,
  onFailure: () => void,
  interval = 2000,
) => {
  let raw = read(directory);
  let current = parseRules(raw);
  let failed = false;
  const refresh = () => {
    try {
      const next = read(directory);
      if (next !== raw) {
        current = parseRules(next);
        raw = next;
      }
      failed = false;
    } catch {
      if (!failed) onFailure();
      failed = true;
    }
  };
  const timer = setInterval(refresh, interval);
  timer.unref();
  return { snapshot: () => current, refresh, stop: () => clearInterval(timer) };
};
