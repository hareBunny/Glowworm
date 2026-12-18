const { spawnSync } = require("node:child_process");
const result = spawnSync(
  process.platform === "win32" ? "python" : "python3",
  ["apps/collector/collect.py"],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
