import { createRequire } from "node:module";
const { Dex } = createRequire(import.meta.url)("../dist/sim");
const champions = Dex.mod("champions");
const names = (dex: { all: () => { name: string }[] }) =>
	[...new Set(dex.all().map((entry) => entry.name))].sort((a, b) =>
		a.localeCompare(b, "en"),
	);
process.stdout.write(
	JSON.stringify(
		{
			bannedMoves: names(champions.moves),
			bannedAbilities: names(champions.abilities),
			bannedItems: names(champions.items),
		},
		null,
		2,
	) + "\n",
);
