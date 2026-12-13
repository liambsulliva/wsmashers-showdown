import { createServer } from "node:http";
import { html } from "./page.mts";
if (process.argv.includes("--offline")) process.stdout.write(html());
else
	createServer((req, res) => {
		if (
			req.method !== "GET" ||
			!["/", "/woodson", "/woodson/"].includes(req.url ?? "")
		) {
			res.writeHead(404).end();
			return;
		}
		try {
			const page = html();
			res.writeHead(200, {
				"Content-Type": "text/html; charset=utf-8",
				"Cache-Control": "no-store",
				"X-Frame-Options": "DENY",
				"X-Content-Type-Options": "nosniff",
				"Referrer-Policy": "no-referrer",
			}).end(page);
		} catch {
			res.writeHead(503).end("The rules are unavailable.");
		}
	}).listen(4387, "127.0.0.1");
