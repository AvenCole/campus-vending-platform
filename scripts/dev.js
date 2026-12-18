import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const children = [
  spawn(process.execPath, ["--watch", "server/index.js"], { stdio: "inherit", env: process.env }),
  spawn(npm, ["run", "dev", "--workspace", "apps/web", "--", "--host", "127.0.0.1"], {
    stdio: "inherit",
    env: process.env,
    shell: process.platform === "win32",
  }),
];

let exiting = false;
function shutdown() {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
for (const child of children) {
  child.on("exit", (code) => {
    if (!exiting && code !== 0) shutdown();
  });
}
