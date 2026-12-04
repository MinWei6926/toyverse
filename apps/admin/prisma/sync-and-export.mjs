import { spawnSync } from "node:child_process";

const steps = [
  ["Synchronizing catalog from the JSON source", ["--experimental-strip-types", "prisma/sync-catalog.mjs", "--apply"]],
  ["Exporting a PostgreSQL snapshot to Excel", ["--experimental-strip-types", "prisma/export-postgres-xlsx.mjs"]],
];

for (const [label, args] of steps) {
  console.log(`\n${label}...`);
  const result = spawnSync(process.execPath, args, { stdio: "inherit", env: process.env, cwd: process.cwd() });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
