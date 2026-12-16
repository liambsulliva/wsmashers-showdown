import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadReplay, replayUrl, saveReplay, serveReplay } from "./replays.mts";

const sample = {
	id: "gen9championsnatdexwoodsonsmashersdraft-42",
	format: "[Gen 9 Champions NatDex] Woodson Smashers Draft",
	formatid: "gen9championsnatdexwoodsonsmashersdraft",
	players: ["Alice", "Bob"],
	log: "|player|p1|Alice|\n|player|p2|Bob|\n|c|☆Alice|</script><script>alert(1)</script>\n|win|Alice",
	uploadtime: 1797411600,
	private: 0,
	password: null,
};

const withServer = async (
	directory: string,
	run: (baseUrl: string) => Promise<void>,
) => {
	const server = createServer((req, res) => {
		if (!serveReplay(req, res, directory)) {
			res.writeHead(404);
			res.end("fallthrough");
		}
	});
	await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
	try {
		const { port } = server.address() as AddressInfo;
		await run(`http://127.0.0.1:${port}`);
	} finally {
		await new Promise<void>(resolve => server.close(() => resolve()));
	}
};

test("saves and serves public replays as html, json and raw log", async () => {
	const dir = mkdtempSync(join(tmpdir(), "woodson-replays-"));
	try {
		const fullid = await saveReplay(sample, dir);
		assert.equal(fullid, sample.id);
		assert.equal(
			replayUrl(fullid, "replay.pokemonshowdown.com"),
			`https://wsmashers.liambsullivan.com/replays/${sample.id}`,
		);
		assert.equal(
			replayUrl(fullid, "example.com/replays/"),
			`https://example.com/replays/${sample.id}`,
		);

		await withServer(dir, async baseUrl => {
			const htmlRes = await fetch(`${baseUrl}/replays/${fullid}`);
			assert.equal(htmlRes.status, 200);
			assert.match(htmlRes.headers.get("content-type") ?? "", /^text\/html/);
			assert.equal(htmlRes.headers.get("referrer-policy"), "no-referrer");
			const html = await htmlRes.text();
			assert.ok(html.includes("replay-embed.js"));
			assert.ok(html.includes(`<input type="hidden" name="replayid" value="${fullid}" />`));
			assert.ok(!html.includes("</script><script>alert(1)</script>"));
			assert.ok(html.includes("<\\/script><script>alert(1)<\\/script>"));

			const headRes = await fetch(`${baseUrl}/replays/${fullid}`, { method: "HEAD" });
			assert.equal(headRes.status, 200);
			assert.equal(await headRes.text(), "");

			const jsonRes = await fetch(`${baseUrl}/replays/${fullid}.json`);
			assert.equal(jsonRes.status, 200);
			assert.equal(jsonRes.headers.get("access-control-allow-origin"), "*");
			const payload = await jsonRes.json() as Record<string, unknown>;
			assert.equal(payload.id, sample.id);
			assert.equal(payload.log, sample.log);
			assert.equal("password" in payload, false);

			const logRes = await fetch(`${baseUrl}/replays/${fullid}.log`);
			assert.equal(logRes.status, 200);
			assert.equal(await logRes.text(), sample.log);

			const nonReplay = await fetch(`${baseUrl}/other`);
			assert.equal(await nonReplay.text(), "fallthrough");
		});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("protects private replays behind their password and rejects invalid slugs", async () => {
	const dir = mkdtempSync(join(tmpdir(), "woodson-replays-"));
	try {
		const publicId = await saveReplay(sample, dir);
		assert.equal(publicId, sample.id);

		const hiddenId = await saveReplay({ ...sample, private: 1, password: null }, dir);
		assert.match(hiddenId, new RegExp(`^${sample.id}-[a-z0-9]{31}pw$`));
		assert.equal(await loadReplay(sample.id, null, dir), null);
		assert.equal(await loadReplay(sample.id, "wrongpassword", dir), null);

		await withServer(dir, async baseUrl => {
			assert.equal((await fetch(`${baseUrl}/replays/${sample.id}`)).status, 404);
			assert.equal((await fetch(`${baseUrl}/replays/${sample.id}-wrongpw`)).status, 404);
			assert.equal((await fetch(`${baseUrl}/replays/..%2Fpackage.json`)).status, 404);
			assert.equal((await fetch(`${baseUrl}/replays/${hiddenId}`, { method: "POST" })).status, 405);

			const res = await fetch(`${baseUrl}/replays/${hiddenId}`);
			assert.equal(res.status, 200);
			assert.equal(res.headers.get("cache-control"), "private, no-store");
			const html = await res.text();
			assert.ok(html.includes(`<meta name="robots" content="noindex" />`));

			const jsonRes = await fetch(`${baseUrl}/replays/${hiddenId}.json`);
			assert.equal(jsonRes.status, 200);
			const payload = await jsonRes.json() as Record<string, unknown>;
			assert.equal("password" in payload, false);
		});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("reports failed saves and keeps serving after damaged files", async () => {
	const dir = mkdtempSync(join(tmpdir(), "woodson-replays-"));
	try {
		const file = join(dir, "file");
		writeFileSync(file, "");
		await assert.rejects(saveReplay(sample, file));
		mkdirSync(join(dir, `${sample.id}.json`));
		await assert.rejects(saveReplay(sample, dir));
		assert.deepEqual(readdirSync(dir).filter(name => name.endsWith(".tmp")), []);

		writeFileSync(join(dir, "gen9ou-1.json"), "{");
		writeFileSync(
			join(dir, "gen9ou-2.json"),
			JSON.stringify({ ...sample, id: "gen9ou-2", players: null }),
		);
		const publicId = await saveReplay({ ...sample, id: "gen9ou-3" }, dir);
		await withServer(dir, async baseUrl => {
			assert.equal((await fetch(`${baseUrl}/replays/${sample.id}`)).status, 404);
			assert.equal((await fetch(`${baseUrl}/replays/gen9ou-1`)).status, 404);
			assert.equal((await fetch(`${baseUrl}/replays/gen9ou-2`)).status, 500);
			assert.equal((await fetch(`${baseUrl}/replays/${publicId}`)).status, 200);
		});
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("keeps the last save when saves of one battle overlap", async () => {
	const dir = mkdtempSync(join(tmpdir(), "woodson-replays-"));
	try {
		const early = saveReplay({ ...sample, log: "early".repeat(2_000_000) }, dir);
		const final = saveReplay({ ...sample, log: "final" }, dir);
		await Promise.all([early, final]);
		assert.equal((await loadReplay(sample.id, null, dir))?.log, "final");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
