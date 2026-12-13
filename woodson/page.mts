import choices from "./choices.json" with { type: "json" };

import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { createHash } from "node:crypto";
import { known, parseRules } from "./rules.mts";
import base from "./woodson-smashers.json" with { type: "json" };
import catalog from "./catalog.json" with { type: "json" };
export const html = (admin = false) => {
	const template = readFileSync("editor.html", "utf8");
	const script = stripTypeScriptTypes(readFileSync("editor.mts", "utf8"));
	const raw = readFileSync("live/rules.json", "utf8");
	const { revision } = parseRules(raw);
	const data = JSON.stringify({
		revision: admin ? revision : null,
		initial: JSON.parse(raw),
		dex: JSON.parse(readFileSync("dex.json", "utf8")),
		pool: {
			allowed: catalog.filter(known),
			bannedMoves: choices.bannedMoves,
			bannedItems: choices.bannedItems,
			bannedAbilities: choices.bannedAbilities,
		},
		shared: base.eligibility.sharedFormExceptions,
	}).replaceAll("<", "\\u003c");
	const hash = createHash("sha256").update(script).digest("base64");
	return template
		.replace(
			"Download proposal",
			admin ? "Publish changes" : "Download proposal",
		)
		.replace(
			"</aside>",
			admin ? '<button id="logout">Sign out</button></aside>' : "</aside>",
		)
		.replace(
			"<head>",
			() =>
				`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; connect-src ${admin ? "'self'" : "'none'"}; form-action 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'">`,
		)
		.replace(
			"</body>",
			() =>
				`<script type="application/json" data-rules>${data}</script><script>${script}</script></body>`,
		);
};
