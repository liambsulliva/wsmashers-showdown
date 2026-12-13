import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { spawn } from "node:child_process";
import {
	mkdtempSync,
	mkdirSync,
	copyFileSync,
	rmSync,
	writeFileSync,
	readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseRules } from "./rules.mts";

test("requires a session and a current revision before publishing", async (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "woodson-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	mkdirSync(join(cwd, "live"));
	for (const file of [
		"editor.html",
		"login.html",
		"editor.mts",
		"dex.json",
		"live/rules.json",
	])
		copyFileSync(file, join(cwd, file));
	const username = randomBytes(10).toString("hex"),
		password = randomBytes(12).toString("hex");
	const path = join(cwd, "auth");
	writeFileSync(
		path,
		JSON.stringify({
			username: await hash(username, 4),
			password: await hash(password, 4),
		}),
	);
	const child = spawn(
		process.execPath,
		[
			"--disable-proto=throw",
			"--disallow-code-generation-from-strings",
			resolve("admin.mts"),
		],
		{ cwd, env: { ...process.env, ADMIN_HASH_PATH: path }, stdio: "inherit" },
	);
	t.after(() => child.kill());
	const url = "http://127.0.0.1:8090/admin/";
	for (let i = 0; i < 40; i++) {
		try {
			if ((await fetch(url)).ok) break;
		} catch {
			await delay(50);
		}
	}
	const raw = readFileSync("live/rules.json", "utf8");
	const revision = parseRules(raw).revision;
	const origin = "https://wsmashers.liambsullivan.com";
	let cookie = "";
	const post = (route: string, body: string, source = origin) =>
		fetch(url + route, {
			method: "POST",
			redirect: "manual",
			headers: {
				origin: source,
				cookie,
				"if-match": revision,
				"content-type": "application/json",
			},
			body,
		});
	assert.equal((await post("rules", raw)).status, 401);
	const form = await fetch(url);
	assert.equal(form.headers.get("referrer-policy"), "same-origin");
	const missing = await fetch(url + "login", { method: "POST" });
	assert.equal(missing.status, 403);
	assert.equal((await post("login", "", "null")).status, 403);
	assert.equal((await post("login", "", "https://example.org")).status, 403);
	const login = await post(
		"login",
		new URLSearchParams({ username, password }).toString(),
	);
	assert.equal(login.status, 303);
	cookie = login.headers.get("set-cookie")!.split(";")[0];
	const page = await (await fetch(url, { headers: { cookie } })).text();
	assert.ok(page.includes("Publish changes"));
	assert.equal((await post("rules", raw, "https://example.org")).status, 403);
	assert.equal((await post("rules", "{}")).status, 400);
	const updated = JSON.stringify({
		...JSON.parse(raw),
		bannedItems: ["Leftovers"],
	});
	assert.equal((await post("rules", updated)).status, 204);
	assert.equal((await post("rules", raw)).status, 409);
	assert.equal((await post("logout", "")).status, 204);
	assert.equal((await post("rules", raw)).status, 401);
});
