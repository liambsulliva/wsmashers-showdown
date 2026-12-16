import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface LocalReplayInput {
	id: string;
	format: string;
	formatid: string;
	players: string[];
	log: string;
	uploadtime: number;
	private: number;
	password: string | null;
}

export interface StoredReplay extends LocalReplayInput {}

const defaultDirectory = fileURLToPath(new URL("../databases/replays", import.meta.url));
const defaultRoute = "wsmashers.liambsullivan.com/replays";
const passwordAlphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
const idPattern = /^[a-z0-9]+-[0-9]+$/;
const passwordPattern = /^[a-z0-9]{1,64}$/;
const slugPattern = /^([a-z0-9]+-[0-9]+)(?:-([a-z0-9]{1,64})pw)?$/;

const generatePassword = (length = 31) => {
	let out = "";
	for (let i = 0; i < length; i++) {
		out += passwordAlphabet[randomInt(0, passwordAlphabet.length)];
	}
	return out;
};

const escapeHtml = (value: string) =>
	value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

const toId = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const passwordsMatch = (expected: string, actual: string) => {
	const a = Buffer.from(expected, "utf8");
	const b = Buffer.from(actual, "utf8");
	return a.length === b.length && timingSafeEqual(a, b);
};

export const replayUrl = (fullid: string, route?: string) => {
	const base = route && route !== "replay.pokemonshowdown.com" ? route : defaultRoute;
	return `https://${base.replace(/\/+$/, "")}/${fullid}`;
};

const writeRecord = async (record: StoredReplay, directory: string) => {
	await mkdir(directory, { recursive: true });
	const temp = join(directory, `.${record.id}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`);
	try {
		await writeFile(temp, JSON.stringify(record), "utf8");
		await rename(temp, join(directory, `${record.id}.json`));
	} catch (error) {
		await unlink(temp).catch(() => {});
		throw error;
	}
};

// write one at a time, so a slow early save can't replace the final log
let lastWrite: Promise<void> = Promise.resolve();

export const saveReplay = async (input: LocalReplayInput, directory = defaultDirectory) => {
	if (!idPattern.test(input.id)) {
		throw new Error(`Invalid replay id: ${input.id}`);
	}
	let password = input.password;
	if (password) {
		if (!passwordPattern.test(password)) {
			throw new Error("Invalid replay password");
		}
	} else if (input.private === 1) {
		password = generatePassword();
	} else {
		password = null;
	}
	const record: StoredReplay = {
		id: input.id,
		format: input.format,
		formatid: input.formatid,
		players: input.players,
		log: input.log,
		uploadtime: input.uploadtime,
		private: input.private,
		password,
	};
	const write = lastWrite.then(() => writeRecord(record, directory));
	lastWrite = write.catch(() => {});
	await write;
	return password ? `${input.id}-${password}pw` : input.id;
};

export const loadReplay = async (
	id: string,
	password: string | null,
	directory = defaultDirectory,
): Promise<StoredReplay | null> => {
	if (!idPattern.test(id)) return null;
	let raw: string;
	try {
		raw = await readFile(join(directory, `${id}.json`), "utf8");
	} catch {
		return null;
	}
	let stored: StoredReplay;
	try {
		stored = JSON.parse(raw) as StoredReplay;
	} catch {
		return null;
	}
	if (!stored || stored.id !== id || typeof stored.log !== "string") return null;
	if (stored.password) {
		if (!password || !passwordsMatch(stored.password, password)) return null;
	} else if (stored.private === 1 || password !== null) {
		return null;
	}
	return stored;
};

const parseSlug = (rawPath: string) => {
	let format: "html" | "json" | "log" = "html";
	let slug = rawPath;
	if (slug.endsWith(".json")) {
		format = "json";
		slug = slug.slice(0, -5);
	} else if (slug.endsWith(".log")) {
		format = "log";
		slug = slug.slice(0, -4);
	} else if (slug.endsWith("/")) {
		slug = slug.slice(0, -1);
	}
	const match = slugPattern.exec(slug);
	if (!match) return null;
	return { id: match[1], password: match[2] ?? null, format };
};

export const renderReplayPage = (
	replay: StoredReplay,
	fullid: string,
	route?: string,
	day = Math.floor(Date.now() / 86400000),
) => {
	const playersTitle = replay.players.length ? replay.players.join(" vs. ") : "Battle";
	const playersHtml = replay.players.length
		? replay.players
			.map(
				name =>
					`<a href="https://pokemonshowdown.com/users/${toId(name)}" class="subtle" target="_blank" rel="noopener">${escapeHtml(name)}</a>`,
			)
			.join(" vs. ")
		: "Battle";
	const title = `${replay.format} replay: ${playersTitle}`;
	const ogTitle = `${playersTitle} | ${replay.format}`;
	const url = replayUrl(fullid, route);
	//! replay-embed.js decodes \/ back into /, which also keeps </script> out of the tag
	const escapedLog = replay.log.replace(/\//g, "\\/");
	const robotsMeta = replay.private ? `<meta name="robots" content="noindex" />\n` : "";
	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
${robotsMeta}<meta property="og:type" content="website" />
<meta property="og:title" content="${escapeHtml(ogTitle)}" />
<meta property="og:url" content="${escapeHtml(url)}" />
<link rel="icon" href="/favicon.ico" />
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<style>
html,body {font-family:Verdana, sans-serif;font-size:10pt;margin:0;padding:0;}
body {padding:12px 0;}
.subtle {color:#3A4A66;}
</style>
</head>
<body>
<div class="wrapper replay-wrapper" style="max-width:1180px;margin:0 auto">
<input type="hidden" name="replayid" value="${escapeHtml(fullid)}" />
<div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div>
<h1 style="font-weight:normal;text-align:center"><strong>${escapeHtml(replay.format)}</strong><br />${playersHtml}</h1>
<script type="text/plain" class="battle-log-data">${escapedLog}</script>
</div>
<script src="https://play.pokemonshowdown.com/js/replay-embed.js?version${day}"></script>
</body>
</html>
`;
};

const sendResponse = (
	req: IncomingMessage,
	res: ServerResponse,
	status: number,
	headers: Record<string, string>,
	body: string,
) => {
	const buffer = Buffer.from(body, "utf8");
	res.writeHead(status, {
		...headers,
		"Content-Length": String(buffer.length),
		"X-Content-Type-Options": "nosniff",
		"Referrer-Policy": "no-referrer",
	});
	if (req.method === "HEAD") {
		res.end();
		return;
	}
	res.end(buffer);
};

const sendReplay = async (
	req: IncomingMessage,
	res: ServerResponse,
	pathname: string,
	directory: string,
	route?: string,
) => {
	const parsed = pathname.startsWith("/replays/") ? parseSlug(pathname.slice(9)) : null;
	if (!parsed) {
		sendResponse(req, res, 404, { "Content-Type": "text/plain; charset=utf-8" }, "Replay not found\n");
		return;
	}
	const replay = await loadReplay(parsed.id, parsed.password, directory);
	if (!replay) {
		sendResponse(req, res, 404, { "Content-Type": "text/plain; charset=utf-8" }, "Replay not found\n");
		return;
	}
	const fullid = replay.password ? `${replay.id}-${replay.password}pw` : replay.id;
	const cacheControl = replay.private ? "private, no-store" : "no-cache";
	if (parsed.format === "json") {
		const { password: _password, ...publicFields } = replay;
		sendResponse(
			req,
			res,
			200,
			{
				"Content-Type": "application/json; charset=utf-8",
				"Cache-Control": cacheControl,
				"Access-Control-Allow-Origin": "*",
			},
			JSON.stringify(publicFields),
		);
		return;
	}
	if (parsed.format === "log") {
		sendResponse(
			req,
			res,
			200,
			{
				"Content-Type": "text/plain; charset=utf-8",
				"Cache-Control": cacheControl,
				"Access-Control-Allow-Origin": "*",
			},
			replay.log,
		);
		return;
	}
	sendResponse(
		req,
		res,
		200,
		{
			"Content-Type": "text/html; charset=utf-8",
			"Cache-Control": cacheControl,
		},
		renderReplayPage(replay, fullid, route),
	);
};

export const serveReplay = (
	req: IncomingMessage,
	res: ServerResponse,
	directory = defaultDirectory,
	route?: string,
) => {
	if (!req.url) return false;
	let pathname: string;
	try {
		pathname = new URL(req.url, "http://localhost").pathname;
	} catch {
		return false;
	}
	if (pathname !== "/replays" && !pathname.startsWith("/replays/")) {
		return false;
	}
	if (req.method !== "GET" && req.method !== "HEAD") {
		sendResponse(
			req,
			res,
			405,
			{ "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" },
			"Method Not Allowed\n",
		);
		return true;
	}
	sendReplay(req, res, pathname, directory, route).catch(() => {
		if (res.headersSent) res.destroy();
		else sendResponse(req, res, 500, { "Content-Type": "text/plain; charset=utf-8" }, "Replay unavailable\n");
	});
	return true;
};
