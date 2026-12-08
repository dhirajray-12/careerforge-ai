// eslint-disable-next-line @typescript-eslint/no-require-imports -- PM2 loads its ecosystem as CommonJS.
const path = require("node:path");

const release = path.resolve(__dirname, "../..");
const root = process.env.CAREERFORGE_ROOT || "/var/www/careerforge-ai";
const shared = path.join(root, "shared");
const common = {
  cwd: path.join(root, "current", "backend"),
  script: "dist/server.js",
  interpreter: process.execPath,
  node_args: ["--env-file=" + path.join(shared, ".env")],
  exec_mode: "fork",
  instances: 1,
  autorestart: true,
  wait_ready: true,
  listen_timeout: 60_000,
  kill_timeout: 120_000,
  min_uptime: 10_000,
  max_restarts: 10,
  exp_backoff_restart_delay: 1_000,
};

function app(role, memory) {
  const name = "careerforge-" + role;
  return {
    ...common,
    name,
    max_memory_restart: memory,
    out_file: path.join(shared, "logs", name + ".out.log"),
    error_file: path.join(shared, "logs", name + ".error.log"),
    env: {
      NODE_ENV: "production",
      PROCESS_ROLE: role,
      PROCESS_RELEASE: path.basename(release),
      PORT: "5000",
      TZ: "UTC",
    },
  };
}

module.exports = { apps: [app("worker", "512M"), app("api", "512M")] };
