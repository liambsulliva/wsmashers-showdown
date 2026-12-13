import {
  writeFileSync,
  renameSync,
  readFileSync,
  chmodSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { parseRules } from "./rules.mts";

let size = 0;
const chunks: Buffer[] = [];
for await (const chunk of process.stdin) {
  size += chunk.length;
  if (size > 131072) throw Error("Rules exceed 128 KiB");
  chunks.push(chunk);
}
const rules = parseRules(
  new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
);
const { allowed, banned, bannedAbilities, bannedItems, bannedMoves } = rules;
const body =
  JSON.stringify(
    { allowed, banned, bannedMoves, bannedItems, bannedAbilities },
    null,
    2,
  ) + "\n";
const revision = parseRules(body).revision;
const previous = readFileSync("live/rules.json", "utf8");
const old = parseRules(previous).revision;
mkdirSync("history", { recursive: true, mode: 0o700 });
const backup = "history/" + old + ".json";
try {
  writeFileSync(backup, previous, { flag: "wx", mode: 0o400 });
} catch (error) {
  if (
    (error as NodeJS.ErrnoException).code !== "EEXIST" ||
    readFileSync(backup, "utf8") !== previous
  )
    throw error;
}
const temp = "live/." + randomUUID();
writeFileSync(temp, body, { flag: "wx", mode: 0o600 });
try {
  chmodSync(temp, 0o644);
  renameSync(temp, "live/rules.json");
} finally {
  rmSync(temp, { force: true });
}
process.stdout.write(
  "Published " + revision + "\nPrevious revision " + old + "\n",
);
