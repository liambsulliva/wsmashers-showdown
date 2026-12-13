import choices from "./choices.json" with { type: "json" };
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { createHash } from "node:crypto";
import { known, parseRules } from "./rules.mts";
import base from "./woodson-smashers.json" with { type: "json" };
import catalog from "./catalog.json" with { type: "json" };
const html = () => {
  const template = readFileSync("editor.html", "utf8");
  const script = stripTypeScriptTypes(readFileSync("editor.mts", "utf8"));
  const raw = readFileSync("live/rules.json", "utf8");
  parseRules(raw);
  const data = JSON.stringify({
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
      "<head>",
      () =>
        `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'">`,
    )
    .replace(
      "</body>",
      () =>
        `<script type="application/json" data-rules>${data}</script><script>${script}</script></body>`,
    );
};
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
      res
        .writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Frame-Options": "DENY",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        })
        .end(page);
    } catch {
      res.writeHead(503).end("The rules are unavailable.");
    }
  }).listen(4387, "127.0.0.1");
