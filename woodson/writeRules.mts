import {
	writeFileSync,
	renameSync,
	readFileSync,
	chmodSync,
	mkdirSync,
	rmSync,
	readdirSync,
	statSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { parseRules } from "./rules.mts";

export const publish = (raw: string, expected?: string) => {
	const rules = parseRules(raw);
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
	if (expected && expected !== old) throw new Error("stale");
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
	const backups = readdirSync("history")
		.filter((name) => /^[a-f0-9]{64}\.json$/.test(name))
		.map((name) => "history/" + name)
		.filter((path) => path !== backup);
	backups.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
	for (const path of backups.slice(31)) rmSync(path);
	const temp = "live/." + randomUUID();
	writeFileSync(temp, body, { flag: "wx", mode: 0o600 });
	try {
		chmodSync(temp, 0o644);
		renameSync(temp, "live/rules.json");
	} finally {
		rmSync(temp, { force: true });
	}
	return { revision, old };
};
