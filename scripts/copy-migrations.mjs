import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const dir = join(process.cwd(), "supabase", "migrations");
const [fromArg, toArg] = process.argv.slice(2);
const from = fromArg ? Number(fromArg) : 1;
const to = toArg ? Number(toArg) : Infinity;

if (!Number.isInteger(from) || (toArg && !Number.isInteger(to))) {
  console.error("Usage: pnpm db:copy <from> [to]   e.g. pnpm db:copy 11");
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((name) => /^\d{3}_.+\.sql$/.test(name))
  .sort()
  .filter((name) => {
    const n = Number(name.slice(0, 3));
    return n >= from && n <= to;
  });

if (files.length === 0) {
  console.error(`No migrations found between ${from} and ${toArg ?? "the latest"}.`);
  process.exit(1);
}

const parts = files.map(
  (name) => `-- ===== ${name} =====\n\n${readFileSync(join(dir, name), "utf8").trim()}\n`,
);

const sql = `-- Migrations ${files[0]} to ${files.at(-1)}, in one transaction.\n-- If any statement fails, nothing is applied.\n\nBEGIN;\n\n${parts.join("\n")}\nCOMMIT;\n`;

const copy = spawnSync("pbcopy", { input: sql });

if (copy.status === 0) {
  console.log(`Copied ${files.length} migrations to the clipboard:`);
  files.forEach((name) => console.log(`  ${name}`));
  console.log("Paste it into the Supabase SQL editor and run it.");
} else {
  const out = join(process.cwd(), "migrations-bundle.sql");
  writeFileSync(out, sql);
  console.log(`pbcopy is not available. Wrote ${files.length} migrations to ${out}.`);
}
