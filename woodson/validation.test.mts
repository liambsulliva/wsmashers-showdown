import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
const { Dex, TeamValidator, Teams } = createRequire(import.meta.url)("../dist/sim");
const validator = TeamValidator.get("gen9championsnatdexwoodsonsmashersdraft");
const set = (spec: string) => {
	const [pokemon, ability, moves] = spec.split("|");
	return Teams.import(
		pokemon +
			"\nAbility: " +
			ability +
			"\nEVs: 32 Atk / 32 Spe / 2 HP\n- " +
			moves.split(",").join("\n- "),
	)[0];
};
const legal = [
	"Landorus|Sheer Force|Earth Power",
	"Urshifu|Unseen Fist|Wicked Blow",
	"Baxcalibur @ Baxcalibrite|Thermal Exchange|Ice Shard",
	"Audino @ Audinite|Regenerator|Protect",
	"Blastoise|Torrent|Surf",
	"Greninja|Torrent|Surf",
];
test("validates six level 100 sets with the league exceptions", () => {
	const team = legal.map(set);
	assert.equal(validator.validateTeam(team), null);
	assert.deepEqual(
		team.map((s: { level: number }) => s.level),
		Array(6).fill(100),
	);
	assert.ok(validator.validateTeam(legal.slice(1).map(set)));
	assert.ok(
		validator.validateTeam(
			legal.map((s, i) => ({ ...set(s), level: i === 1 ? 50 : 100 })),
		),
	);
	for (const spec of [
		"Landorus-Therian|Intimidate|Earthquake",
		"Urshifu-Rapid-Strike|Unseen Fist|Surging Strikes",
		"Slowbro|Regenerator|Teleport",
		"Terapagos|Tera Shift|Tera Starstorm",
		"Wishiwashi|Schooling|Surf",
		"Keldeo|Justified|Secret Sword",
		"Silvally @ Fire Memory|RKS System|Multi-Attack",
	]) {
		assert.equal(validator.validateSet(set(spec), {}), null);
	}
});
test("allows cosmetic forms and keeps forms that play differently out", () => {
	for (const spec of [
		"Gastrodon-East|Sticky Hold|Surf",
		"Vivillon-Icy Snow|Compound Eyes|Hurricane",
		"Vivillon-Pokeball|Compound Eyes|Hurricane",
		"Alcremie-Ruby-Cream|Sweet Veil|Dazzling Gleam",
		"Florges-Blue|Flower Veil|Moonblast",
		"Furfrou-Dandy|Fur Coat|Return",
		"Polteageist-Antique|Weak Armor|Shadow Ball",
		"Sinistcha-Masterpiece|Hospitality|Shadow Ball",
		"Zarude-Dada|Leaf Guard|Power Whip",
		"Pikachu-Original|Static|Thunderbolt",
	]) {
		const errors = validator.validateSet(set(spec), {});
		assert.ok(!errors?.join(" ").includes("not eligible"), spec + " " + errors);
	}
	for (const id of ["shayminsky", "kyuremblack", "necrozmaduskmane", "calyrexshadow", "mimikyutotem", "pikachustarter"]) {
		assert.equal(validator.woodson.permits(id), false, id);
	}
});
test("preserves move restrictions and checks the form selected by the stone", () => {
	for (const [spec, reason] of [
		["Audino|Regenerator|Protect", "not eligible"],
		["Kangaskhan @ Kangaskhanite|Scrappy|Protect", "not eligible"],
		["Baxcalibur|Thermal Exchange|Flamethrower", "can't learn"],
		[
			"Barbaracle @ Barbaracite|Tough Claws|Shell Smash",
			"cannot use Shell Smash",
		],
		[
			"Blastoise @ Blastoisinite|Torrent|Shell Smash",
			"cannot use Shell Smash",
		],
		["Greninja|Battle Bond|Surf", "cannot use Battle Bond"],
		[
			"Slowbro-Galar @ Slowbronite|Regenerator|Protect",
			"cannot use Slowbronite",
		],
		[
			"Baxcalibur @ Quick Claw|Thermal Exchange|Protect",
			"Quick Claw is banned",
		],
	]) {
		const errors = validator.validateSet(set(spec), {});
		assert.ok(errors?.join(" ").includes(reason), spec + " " + errors);
	}
	assert.deepEqual(validator.validateSet(set("Raichu @ Raichunite Y|Static|Sing"), {}), [
		"Mega Raichu Y cannot use Sing.",
	]);
	assert.deepEqual(validator.validateSet(set("Clefable|Magic Guard|Teleport,Wish"), {}), [
		"Wish and Teleport cannot share a set.",
	]);
});
test("every format builds and the client defaults to woodson", () => {
	const shown = Dex.formats
		.all()
		.filter(
			(f: any) => f.name && (f.searchShow || f.challengeShow || f.tournamentShow),
		);
	for (const f of Dex.formats.all()) if (f.name) Dex.formats.getRuleTable(f);
	assert.ok(!shown.some((f: any) => f.id === "gen9randombattle"));
	assert.equal(
		shown.find((f: any) => f.searchShow && f.challengeShow)?.id,
		"gen9championsnatdexwoodsonsmashersdraft",
	);
});
test("the client lets woodson teams use level 100", () => {
	const { id } = Dex.formats.get("[Gen 9 Champions NatDex] Woodson Smashers Draft");
	//! the showdown client locks champions formats to level 50 unless the id has natdex or nationaldex
	assert.match(id, /natdex|nationaldex/);
});
