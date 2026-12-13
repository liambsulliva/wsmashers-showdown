import { hash } from "bcryptjs";
import { readFileSync } from "node:fs";
const encode = async (path: string) => {
	const value = readFileSync(path, "utf8").replace(/\r?\n$/, "");
	if (!value || Buffer.byteLength(value) > 72 || /[\r\n\0]/.test(value))
		throw Error("Use one line of 1 to 72 bytes.");
	return hash(value, 12);
};
const username = await encode(process.argv[2]);
const password = await encode(process.argv[3]);
process.stdout.write(JSON.stringify({ username, password }));
