import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const linux = fileURLToPath(new URL("../", import.meta.url));
const nginx = process.env.NGINX_BIN || "nginx";
const slash = (value) => value.replaceAll("\\", "/");

function bind(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

async function port() {
  const probe = http.createServer();
  const value = await bind(probe);
  await new Promise((resolve) => probe.close(resolve));
  return value;
}

function request(client, port, uri, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = client.get(
      {
        hostname: "127.0.0.1",
        port,
        path: uri,
        headers: { host: "careerforge.test", ...headers },
        // Only the loopback fixture uses a locally generated certificate.
        rejectUnauthorized: false,
      },
      resolve,
    );
    req.on("error", reject);
    req.setTimeout(3000, () =>
      req.destroy(new Error("Fixture request timed out")),
    );
  });
}

async function body(response) {
  let value = "";
  for await (const chunk of response) value += chunk;
  return value;
}

async function main() {
  const temporary = fs.mkdtempSync(path.join(tmpdir(), "careerforge-nginx-"));
  let edge;
  let stream;
  const fixture = http.createServer((req, res) => {
    if (req.url === "/api/v1/test-stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("event: status\ndata: ready\n\n");
      stream = res;
      return;
    }
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        ip: req.headers["x-forwarded-for"],
        proto: req.headers["x-forwarded-proto"],
      }),
    );
  });
  try {
    const backend = await bind(fixture);
    const plain = await port();
    const secure = await port();
    const prefix = slash(temporary);
    const key = process.env.TEST_TLS_KEY || path.join(temporary, "fixture.key");
    const crt =
      process.env.TEST_TLS_CERT || path.join(temporary, "fixture.crt");
    if (!process.env.TEST_TLS_KEY || !process.env.TEST_TLS_CERT) {
      execFileSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-days",
          "1",
          "-subj",
          "/CN=careerforge.test",
          "-keyout",
          key,
          "-out",
          crt,
        ],
        { stdio: "ignore" },
      );
    }
    fs.mkdirSync(path.join(temporary, "current/frontend/dist"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(temporary, "shared/assets"), { recursive: true });
    fs.mkdirSync(path.join(temporary, "logs"));
    fs.writeFileSync(
      path.join(temporary, "current/frontend/dist/index.html"),
      "<h1>CareerForge fixture</h1>",
    );
    fs.writeFileSync(
      path.join(temporary, "shared/assets/app-test.js"),
      "console.log('fixture')",
    );
    fs.writeFileSync(
      path.join(temporary, "shared/assets/.private"),
      "test-only file",
    );
    const proxy = fs
      .readFileSync(path.join(linux, "nginx/proxy.conf"), "utf8")
      .replace("127.0.0.1:5000", "127.0.0.1:" + backend);
    fs.writeFileSync(path.join(temporary, "proxy.conf"), proxy);
    const virtualHost = fs
      .readFileSync(path.join(linux, "nginx/careerforge.conf.template"), "utf8")
      .replaceAll("__DOMAIN__", "careerforge.test")
      .replaceAll("__ROOT__", prefix)
      .replaceAll("__PROXY__", prefix + "/proxy.conf")
      .replace(/listen \[::\]:[^;]+;/g, "")
      .replace("listen 80;", "listen 127.0.0.1:" + plain + ";")
      .replace("listen 443 ssl;", "listen 127.0.0.1:" + secure + " ssl;")
      .replace(
        /\/etc\/letsencrypt\/live\/careerforge.test\/fullchain.pem/g,
        '"' + slash(crt) + '"',
      )
      .replace(
        /\/etc\/letsencrypt\/live\/careerforge.test\/privkey.pem/g,
        '"' + slash(key) + '"',
      )
      .replaceAll("/var/log/nginx/", "");
    fs.writeFileSync(
      path.join(temporary, "nginx.conf"),
      `
      pid fixture.pid;
      error_log fixture-error.log;
      events {}
      http {
        client_body_temp_path client_temp;
        proxy_temp_path proxy_temp;
        fastcgi_temp_path fastcgi_temp;
        uwsgi_temp_path uwsgi_temp;
        scgi_temp_path scgi_temp;
        default_type application/octet-stream;
        types { text/html html; application/javascript js; }
        ${virtualHost}
      }
    `,
    );
    const config = ["-p", prefix + "/", "-c", "nginx.conf"];
    execFileSync(nginx, [...config, "-t"], { stdio: "inherit" });
    edge = spawn(nginx, [...config, "-g", "daemon off;"], {
      stdio: "inherit",
      windowsHide: true,
    });
    for (let attempts = 0; ; attempts++) {
      try {
        const response = await request(http, plain, "/workspace");
        assert.equal(response.statusCode, 308);
        assert.equal(
          response.headers.location,
          "https://careerforge.test/workspace",
        );
        response.resume();
        break;
      } catch (error) {
        if (attempts === 30 || error.code !== "ECONNREFUSED") throw error;
        await delay(100);
      }
    }
    const page = await request(https, secure, "/workspace/planner");
    assert.equal(page.statusCode, 200);
    assert.ok(page.headers["strict-transport-security"]);
    assert.match(await body(page), /CareerForge fixture/);
    const asset = await request(https, secure, "/assets/app-test.js");
    assert.match(asset.headers["cache-control"], /max-age=31536000/);
    asset.resume();
    const missing = await request(https, secure, "/assets/missing.js");
    assert.equal(missing.statusCode, 404);
    missing.resume();
    const hidden = await request(https, secure, "/assets/.private");
    assert.equal(hidden.statusCode, 404);
    hidden.resume();
    const api = await request(https, secure, "/api/v1/missing?secret=fixture");
    assert.equal(api.statusCode, 401);
    assert.deepEqual(JSON.parse(await body(api)), {
      ip: "127.0.0.1",
      proto: "https",
    });
    const proxied = await request(https, secure, "/api/v1/missing", {
      "x-forwarded-for": "192.0.2.1",
    });
    assert.equal(JSON.parse(await body(proxied)).ip, "127.0.0.1");
    const live = await request(https, secure, "/api/v1/test-stream", {
      "accept-encoding": "gzip",
    });
    assert.equal(live.statusCode, 200);
    assert.equal(live.headers["content-encoding"], undefined);
    const iterator = live.iterator({ destroyOnReturn: false });
    const first = await iterator.next();
    assert.match(first.value.toString(), /event: status/);
    await iterator.return();
    stream.end("event: done\ndata: complete\n\n");
    assert.match(await body(live), /event: done/);
    for (let offset = 0; offset < 40; offset += 8) {
      await Promise.all(
        Array.from({ length: 8 }, async () => {
          const reply = await request(https, secure, "/workspace");
          assert.equal(reply.statusCode, 200);
          await body(reply);
        }),
      );
    }
    const access = fs.readFileSync(
      path.join(temporary, "careerforge-access.log"),
      "utf8",
    );
    assert.doesNotMatch(access, /secret=fixture/);
    console.log(
      "Nginx passed TLS, redirect, SPA routing, asset caching, API isolation, SSE and 40 local reads.",
    );
  } finally {
    stream?.destroy();
    fixture.close();
    if (edge && edge.exitCode == null) {
      const stopped = new Promise((resolve) => edge.once("exit", resolve));
      try {
        execFileSync(
          nginx,
          ["-p", slash(temporary) + "/", "-c", "nginx.conf", "-s", "quit"],
          { stdio: "ignore" },
        );
      } catch {
        edge.kill();
      }
      const timeout = setTimeout(() => edge.kill(), 3000).unref();
      await stopped;
      clearTimeout(timeout);
    }
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
