// Standup Alibi Sprint — entry writer.
//
// Reads the single-line excuse in entry.txt (same directory as this file),
// enforces the competition gate, and writes it byte-identical to
// $MAKEFUN_OUTPUT_DIR/entry.txt (default /output/entry.txt).
//
// Gate (from the kit's RULES.txt / competition.yaml):
//   - /output/entry.txt must be UTF-8 text of 1 to 180 characters
//     (counted in Unicode code points), not only white space.
//   - The entry must be one line: no line breaks, no control characters,
//     no leading byte-order mark.
// The program exits non-zero and writes nothing when the gate fails, and
// refuses to exit cleanly unless the bytes it wrote read back identical.
//
// Node 22, standard library only, fully deterministic: the output is a
// byte-for-byte copy of entry.txt, never re-encoded or reformatted.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_CHARS = 180;
const MIN_CHARS = 1;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const entryPath = join(scriptDir, "entry.txt");

let raw: Buffer;
try {
  raw = readFileSync(entryPath);
} catch {
  fail(`cannot read ${entryPath}`);
}

// Reject a leading UTF-8 byte-order mark: it is not part of the line and
// would count against the gate and show up in front of the judge.
if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
  fail("entry.txt starts with a UTF-8 byte-order mark (BOM)");
}

// Strict UTF-8 decode: any malformed sequence fails the gate.
let text: string;
try {
  text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
} catch {
  fail("entry.txt is not valid UTF-8");
}

// No control characters at all (tabs included): a one-line excuse has no
// use for them, and a stray newline would break the one-line rule.
// Unicode line/paragraph separators are not control characters, so they
// need their own check: either one would split the line in two.
for (const ch of text) {
  const cp = ch.codePointAt(0)!;
  if (cp < 0x20 || cp === 0x7f || cp === 0x2028 || cp === 0x2029) {
    fail(`entry.txt contains a line-breaking character U+${cp.toString(16).padStart(4, "0")}`);
  }
}

// Count Unicode code points, not UTF-16 code units and not bytes, so an
// apostrophe or any non-ASCII character counts exactly once.
const charCount = [...text].length;
if (charCount < MIN_CHARS || charCount > MAX_CHARS) {
  fail(`entry is ${charCount} characters, outside the ${MIN_CHARS}-${MAX_CHARS} gate`);
}

if (text.trim().length === 0) {
  fail("entry is only white space");
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const outPath = join(outDir, "entry.txt");
mkdirSync(outDir, { recursive: true });

// Write the original bytes, not a re-encoding, so the output is
// byte-identical to entry.txt by construction.
writeFileSync(outPath, raw);

// Read the output back and refuse to exit cleanly unless the bytes match.
const written = readFileSync(outPath);
if (!written.equals(raw)) {
  fail(`${outPath} does not match entry.txt byte for byte`);
}

console.log(`wrote ${outPath}: ${charCount} characters, ${raw.length} bytes`);
