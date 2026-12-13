import { Pokedex } from "../data/pokedex.ts";
import catalog from "./catalog.json" with { type: "json" };
const aliases: Record<string, string> = {
  urshifusinglestrikegmax: "urshifugmax",
  meowsticmega: "meowsticmmega",
  tatsugirimega: "tatsugiricurlymega",
  necrozmadusk: "necrozmaduskmane",
  necrozmadawn: "necrozmadawnwings",
  rockruffowntempo: "rockruffdusk",
  darmanitangalarstandard: "darmanitangalar",
};
const rows = catalog.map((entry) => {
  const id = entry.toLowerCase().replace(/[^a-z0-9]/g, "");
  const key = Pokedex[id]
    ? id
    : (aliases[id] ??
      id
        .replace(/female$/, "f")
        .replace(/(mask|breed)$/, "")
        .replace(
          /(male|redstriped|standard|incarnate|average|ordinary|midday|singlestrike|solo|plant|50|singlestrikegmax)$/,
          "",
        ));
  const p = Pokedex[key];
  if (!p) throw Error(entry);
  return [
    entry,
    {
      id: key,
      num: p.num,
      types: p.types,
      name: p.name,
      stats: Object.values(p.baseStats),
    },
  ];
});
process.stdout.write(JSON.stringify(Object.fromEntries(rows)) + "\n");
