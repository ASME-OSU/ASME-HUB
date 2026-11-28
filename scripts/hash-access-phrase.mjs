import { pbkdf2Sync, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { Writable } from "node:stream";

export function createAccessConfig(phrase) {
  const value = phrase.trim();
  if (!value) throw new Error("The access phrase cannot be empty.");
  const salt = randomBytes(16);
  const iterations = 600000;
  const hash = pbkdf2Sync(value, salt, iterations, 32, "sha256");
  return {
    kdf: "PBKDF2-SHA256",
    salt: salt.toString("base64"),
    iterations,
    hash: hash.toString("base64"),
    sessionHours: 12,
  };
}

async function promptForConfig() {
  if (process.argv.length !== 2 || !process.stdin.isTTY) {
    throw new Error("Run this script in a terminal without arguments and enter the phrase at the hidden prompt.");
  }

  const mutedOutput = new Writable({
    write(_chunk, _encoding, callback) { callback(); },
  });
  const input = createInterface({ input: process.stdin, output: mutedOutput, terminal: true, historySize: 0 });
  const cancel = new AbortController();
  input.once("SIGINT", () => cancel.abort());
  input.once("close", () => cancel.abort());
  process.stderr.write("New access phrase (hidden): ");
  try {
    const phrase = await input.question("", { signal: cancel.signal });
    return createAccessConfig(phrase);
  } finally {
    input.close();
    process.stderr.write("\n");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const access = await promptForConfig();
    console.log(`access: ${JSON.stringify(access, null, 2)},`);
  } catch (error) {
    console.error(error.name === "AbortError" ? "Access phrase entry canceled." : error.message);
    process.exitCode = 1;
  }
}
