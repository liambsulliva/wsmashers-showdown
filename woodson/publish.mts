import { publish } from "./writeRules.mts";
let size = 0;
const chunks: Buffer[] = [];
for await (const chunk of process.stdin) {
	size += chunk.length;
	if (size > 131072) throw Error("Rules exceed 128 KiB");
	chunks.push(chunk);
}
const { revision, old } = publish(
	new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(chunks)),
);
process.stdout.write(
	"Published " + revision + "\nPrevious revision " + old + "\n",
);
