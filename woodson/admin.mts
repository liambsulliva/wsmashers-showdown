import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { compare } from "bcryptjs";
import { html } from "./page.mts";
import { publish } from "./writeRules.mts";

const secrets = JSON.parse(
	readFileSync(process.env.ADMIN_HASH_PATH ?? "/run/secrets/admin", "utf8"),
);
const form = readFileSync("login.html", "utf8");
const sessions = new Map<string, number>();
const cookie = "__Host-woodson";
const attempts: number[] = [];
const server = createServer(async (req, res) => {
	res.setHeader("Cache-Control", "no-store");
	res.setHeader("X-Frame-Options", "DENY");
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("Referrer-Policy", "same-origin");
	const end = (code: number, body = "") => {
		res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" }).end(
			body,
		);
	};
	const login = (status = 200, message = "") => {
		res.setHeader(
			"Content-Security-Policy",
			"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
		);
		end(
			status,
			message ? form.replace("</h2>", "</h2><p>" + message + "</p>") : form,
		);
	};
	try {
		const token =
			req.headers.cookie
				?.split(/; */)
				.find((c) => c.startsWith(cookie + "="))
				?.slice(cookie.length + 1) ?? "";
		const active = (sessions.get(token) ?? 0) > Date.now();
		if (
			req.method === "GET" &&
			["/admin/", "/admin/?published"].includes(req.url ?? "")
		) {
			if (!active) return login();
			return end(200, html(true));
		}
		if (
			req.method !== "POST" ||
			req.headers.origin !== "https://wsmashers.liambsullivan.com"
		)
			return end(403);
		const isLogin = req.url === "/admin/login";
		if (!isLogin && !active) return end(401);
		if (isLogin) {
			while (attempts.length && attempts[0] < Date.now() - 60000)
				attempts.shift();
			if (attempts.length >= 10)
				return login(429, "Too many attempts. Try again in a minute.");
			attempts.push(Date.now());
		}
		const max = isLogin ? 2048 : 131072;
		let length = 0;
		const chunks: Buffer[] = [];
		for await (const chunk of req) {
			length += chunk.length;
			if (length > max) return end(413);
			chunks.push(chunk);
		}
		const body = new TextDecoder("utf8", { fatal: true }).decode(
			Buffer.concat(chunks),
		);
		const setCookie = (value: string, seconds: number) =>
			res.setHeader(
				"Set-Cookie",
				cookie +
					"=" +
					value +
					"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
					seconds,
			);
		if (isLogin) {
			const fields = new URLSearchParams(body);
			const username = fields.get("username") ?? "",
				password = fields.get("password") ?? "";
			if (
				!username ||
				!password ||
				Buffer.byteLength(username) > 72 ||
				Buffer.byteLength(password) > 72
			)
				return login(401, "Check your username and password.");
			const [u, p] = await Promise.all([
				compare(username, secrets.username),
				compare(password, secrets.password),
			]);
			if (!u || !p) return login(401, "Check your username and password.");
			const fresh = randomBytes(32).toString("hex");
			sessions.delete(token);
			if (sessions.size >= 16)
				sessions.delete(sessions.keys().next().value!);
			sessions.set(fresh, Date.now() + 3600000);
			setCookie(fresh, 3600);
			res.writeHead(303, { Location: "/admin/" }).end();
			return;
		}
		if (req.url === "/admin/logout") {
			sessions.delete(token);
			setCookie("", 0);
			return end(204);
		}
		if (
			req.url !== "/admin/rules" ||
			req.headers["content-type"] !== "application/json"
		)
			return end(400);
		const expected = req.headers["if-match"];
		if (!expected || !/^[a-f0-9]{64}$/.test(expected)) return end(428);
		if ((sessions.get(token) ?? 0) <= Date.now()) return end(401);
		publish(body, expected);
		end(204);
	} catch (error) {
		end(error instanceof Error && error.message === "stale" ? 409 : 400);
	}
});
server.requestTimeout = 15000;
server.listen(8090, process.env.ADMIN_HASH_PATH ? "127.0.0.1" : "0.0.0.0");
