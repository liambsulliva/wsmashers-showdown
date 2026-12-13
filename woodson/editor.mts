type Lists = Record<string, string[]>;
const {
	revision,
	dex,
	pool,
	initial,
	shared,
}: {
	revision: string | null;
	dex: Record<
		string,
		{ name: string; types: string[]; num: number; stats: number[] }
	>;
	pool: Lists;
	initial: Lists;
	shared: string[];
} = JSON.parse(document.querySelector("script[data-rules]")!.textContent!);
const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
	document.querySelector<T>(selector)!;
const search = get<HTMLInputElement>("input"),
	filter = get<HTMLSelectElement>("select");
let category = "allowed",
	page = 0;
const categories: Lists = {
	allowed: ["Pokémon"],
	bannedMoves: ["Moves"],
	bannedItems: ["Items"],
	bannedAbilities: ["Abilities"],
};
const selections = Object.fromEntries(
	Object.entries(initial).map(([k, v]) => [k, new Set(v)]),
);
const permitted = (k: string, v: string, original = false): boolean => {
	const has = (key: string, name: string) =>
		original ? initial[key].includes(name) : selections[key].has(name);
	return k === "allowed"
		? has(k, v) ||
				(shared.includes(v) && has(k, v.split("/")[0]) && !has("banned", v))
		: !has(k, v);
};
const label = (v: string) => dex[v]?.name ?? v;
const button = (text: string, action: () => void) => {
	const b = document.createElement("button");
	b.textContent = text;
	b.onclick = action;
	return b;
};
const update = (k: string, v: string, undo = false) => {
	const allow = !permitted(k, v);
	for (const key of k === "allowed" ? ["allowed", "banned"] : [k]) {
		const set = undo
			? initial[key].includes(v)
			: key === "allowed"
				? allow
				: !allow;
		if (set) selections[key].add(v);
		else selections[key].delete(v);
	}
	if (
		permitted(k, v) === permitted(k, v, true) &&
		!undo &&
		(!shared.includes(v) ||
			selections.allowed.has(v.split("/")[0]) ===
				initial.allowed.includes(v.split("/")[0]))
	)
		return update(k, v, true);
	render();
};
const render = () => {
	const changes = get("#changes");
	changes.replaceChildren();
	for (const [k, values] of Object.entries(pool)) {
		for (const v of values) {
			if (permitted(k, v) === permitted(k, v, true)) continue;
			const line = document.createElement("div");
			line.className = "line";
			line.textContent = (permitted(k, v) ? "Allow " : "Ban ") + label(v);
			const undo = button("Undo", () => update(k, v, true));
			if (
				shared.includes(v) &&
				!selections.allowed.has(v) &&
				!selections.banned.has(v)
			)
				undo.onclick = () => update(k, v.split("/")[0], true);
			line.append(undo);
			changes.append(line);
		}
	}
	const n = changes.childElementCount;
	get("#jump").textContent = "Review changes (" + n + ")";
	get("#help").textContent = !selections.allowed.size
		? "Allow at least one Pokémon."
		: n
			? "Review your changes."
			: "Select a row to allow or ban an entry.";
	get<HTMLButtonElement>("#save").disabled = !n || !selections.allowed.size;
	get<HTMLButtonElement>("#reset").disabled = !n;
	const nav = get("nav");
	nav.replaceChildren();
	for (const [k, [title]] of Object.entries(categories)) {
		const tab = button(title, () => {
			category = k;
			search.value = "";
			filter.selectedIndex = 0;
			page = 0;
			render();
			get<HTMLButtonElement>("nav [aria-pressed=true]").focus();
		});
		tab.setAttribute("aria-pressed", String(k === category));
		nav.append(tab);
	}
	search.placeholder =
		"Search " +
		(category === "allowed"
			? "Pokémon"
			: categories[category][0].toLowerCase());
	const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
	const results = pool[category].filter((v) => {
		const ok = permitted(category, v);
		return (
			[true, ok, !ok, ok !== permitted(category, v, true)][
				filter.selectedIndex
			] && normalize(label(v) + " " + v).includes(normalize(search.value))
		);
	});
	const pages = Math.ceil(results.length / 12);
	page = Math.max(0, Math.min(page, pages - 1));
	get("#count").textContent =
		results.length.toLocaleString("en-US") +
		(results.length === 1 ? " result" : " results");
	get("#page").textContent = pages
		? "Page " + (page + 1) + " of " + pages
		: "";
	get<HTMLButtonElement>("#prev").disabled = !page;
	get<HTMLButtonElement>("#next").disabled = page + 1 >= pages;
	const cards = get("#cards");
	get(".stats").hidden = category !== "allowed";
	cards.replaceChildren();
	if (!results.length)
		cards.textContent = "No matches. Try another search or filter.";
	for (const v of results.slice(page * 12, page * 12 + 12)) {
		const ok = permitted(category, v);
		const card = button(label(v), () => {
			const index = Array.from(cards.children).indexOf(card);
			update(category, v);
			(cards.querySelectorAll("button")[index] ?? search).focus({
				preventScroll: true,
			});
		});
		card.setAttribute("aria-pressed", String(ok));
		const state = document.createElement("small");
		state.textContent = ok ? "✓ Allowed" : "⊘ Banned";

		const name = document.createElement("b");
		name.textContent = label(v);
		card.replaceChildren(name);
		if (category === "allowed") {
			const entry = dex[v];
			const num = document.createElement("span");
			num.className = "num";
			num.textContent = String(entry.num);
			card.prepend(num);
			const types = document.createElement("span");
			types.className = "types";
			const colors: Record<string, string> = {
				Normal: "77775f",
				Fire: "bc511b",
				Water: "3267c6",
				Grass: "46822e",
				Ice: "287e89",
				Poison: "923d9f",
				Flying: "775db4",
				Dragon: "6440c9",
				Dark: "634f46",
				Fairy: "b2447c",
				Psychic: "c03267",
				Rock: "89701f",
				Ground: "94642c",
				Steel: "676b87",
				Fighting: "ac302a",
				Bug: "687815",
				Electric: "95700b",
				Ghost: "625083",
			};
			for (const type of entry.types) {
				const tag = document.createElement("span");
				tag.textContent = type;
				tag.style.setProperty("--type", "#" + colors[type]);
				types.append(tag);
			}
			card.append(types);
			for (const value of entry.stats) {
				const cell = document.createElement("span");
				cell.className = "stat";
				cell.textContent = String(value);
				card.append(cell);
			}
		} else card.className = "simple";
		card.append(state);
		cards.append(card);
	}
};
const review = get("#review");
get("#jump").onclick = (event) => {
	event.preventDefault();
	review.focus({ preventScroll: true });
	review.scrollIntoView({ block: "nearest" });
	if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
		review.getAnimations().forEach((animation) => animation.cancel());
		review.animate(
			[{ backgroundColor: "#cedfee" }, { backgroundColor: "#f8f8f8" }],
			{ duration: 600 },
		);
	}
};
search.oninput = filter.onchange = () => {
	page = 0;
	render();
};
get("#prev").onclick = () => {
	page--;
	render();
};
get("#next").onclick = () => {
	page++;
	render();
};
get("#reset").onclick = () => {
	for (const k of Object.keys(initial)) selections[k] = new Set(initial[k]);
	render();
};
if (revision)
	get("#logout").onclick = async () => {
		await fetch("/admin/logout", { method: "POST" });
		location.reload();
	};
get("#save").onclick = async () => {
	const file = Object.fromEntries(
		Object.entries(selections).map(([k, set]) => [k, [...set].sort()]),
	);
	if (revision) {
		if (!confirm("Publish these changes for future team checks?")) return;
		const save = get<HTMLButtonElement>("#save");
		save.disabled = true;
		try {
			const res = await fetch("/admin/rules", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"If-Match": revision,
				},
				body: JSON.stringify(file),
			});
			if (res.ok) {
				location.replace("/admin/?published");
				return;
			}
			get("#help").textContent =
				res.status === 409
					? "Someone changed the rules. Refresh and review your changes."
					: res.status === 401
						? "Your session expired. Sign in again."
						: "The server rejected these changes. Review the selection.";
		} catch {
			get("#help").textContent =
				"Could not confirm publication. Refresh to check the rules.";
		}
		save.disabled = false;
		return;
	}
	const link = document.createElement("a");
	link.href = URL.createObjectURL(
		new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
	);
	link.download = "proposed.json";
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
render();

if (revision && location.search === "?published") {
	get("#help").textContent = "Changes published.";
	history.replaceState(null, "", "/admin/");
}
