import { fileURLToPath } from "node:url";
import { known, watchRules } from "./rules.mts";
import dex from "./dex.json" with { type: "json" };

const names = new Map(
	Object.entries(dex)
		.filter(([name]) => known(name))
		.map(([name, info]) => [info.id, name]),
);
for (const [name, variants] of Object.entries({
	MEOWSTIC_MEGA: ["meowsticfmega"],
	TATSUGIRI_MEGA: ["tatsugiridroopymega", "tatsugiristretchymega"],
	TATSUGIRI: ["tatsugiridroopy", "tatsugiristretchy"],
	MAUSHOLD: ["mausholdfour"],
	SQUAWKABILLY: [
		"squawkabillyblue",
		"squawkabillywhite",
		"squawkabillyyellow",
	],
	TOXTRICITY: ["toxtricitylowkey"],
})) {
	for (const variant of variants)
		names.set(variant, name.replace("_MEGA", "/MEGA"));
}
const store = watchRules(
	fileURLToPath(new URL("./live", import.meta.url)),
	() => {
		process.stderr.write(
			"The Woodson rules update failed validation. The previous rules still apply.\n",
		);
	},
);
const id = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const snapshot = () => {
	store.refresh();
	const data = store.snapshot();
	const moves = new Set(data.bannedMoves.map(id));
	const items = new Set(data.bannedItems.map(id));
	const abilities = new Set(data.bannedAbilities.map(id));
	return {
		permits: (key: string) => data.permits(names.get(key) ?? ""),
		moves,
		items,
		abilities,
	};
};
