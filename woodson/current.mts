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
	PIKACHU: [
		"pikachuoriginal",
		"pikachuhoenn",
		"pikachusinnoh",
		"pikachuunova",
		"pikachukalos",
		"pikachualola",
		"pikachupartner",
		"pikachuworld",
	],
	VIVILLON: ["vivillonfancy", "vivillonpokeball"],
	POLTEAGEIST: ["polteageistantique"],
	SINISTCHA: ["sinistchamasterpiece"],
	ZARUDE: ["zarudedada"],
})) {
	for (const variant of variants)
		names.set(variant, name.replace("_MEGA", "/MEGA"));
}
const aliases: Record<string, string> = {
	terapagos: "TERAPAGOS/TERASTAL",
	wishiwashi: "WISHIWASHI/SCHOOL",
	keldeoresolute: "KELDEO/ORDINARY",
	...Object.fromEntries(
		[
			"bug", "dark", "dragon", "electric", "fairy", "fighting", "fire", "flying",
			"ghost", "grass", "ground", "ice", "poison", "psychic", "rock", "steel", "water",
		].map(type => [`silvally${type}`, "SILVALLY"]),
	),
};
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
	const banned = new Set(data.banned);
	const moves = new Set(data.bannedMoves.map(id));
	const items = new Set(data.bannedItems.map(id));
	const abilities = new Set(data.bannedAbilities.map(id));
	return {
		permits: (key: string) => {
			const direct = names.get(key);
			if (direct && data.permits(direct)) return true;
			const alias = aliases[key];
			return Boolean(
				alias && (!direct || !banned.has(direct)) && data.permits(alias),
			);
		},
		moves,
		items,
		abilities,
	};
};
