import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./install-server-key.mjs", import.meta.url));
const KEY = "wrk_test_0123456789abcdefSECRET";

/** A repository that ignores .env, with its own temp folder outside it. */
function setup(t, { ignore = ".env\n" } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "kit-test-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const repo = path.join(base, "repo");
  const temp = path.join(base, "tmp");
  fs.mkdirSync(path.join(repo, "backend"), { recursive: true });
  fs.mkdirSync(temp);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  fs.writeFileSync(path.join(repo, ".gitignore"), ignore);
  const run = (...args) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: repo, env: { ...process.env, TMPDIR: temp, TEMP: temp } });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => (stdout += chunk));
      child.stderr.on("data", (chunk) => (stderr += chunk));
      child.on("close", (code) => resolve({ code, stdout, stderr }));
    });
  return { base, repo, temp, run, env: path.join(repo, "backend", ".env") };
}

/** A mock claim endpoint. `answer` returns [status, body] and can change the repository first. */
async function claimServer(t, answer = () => [200, { api_key: KEY, key_id: "key-1" }]) {
  const requests = [];
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    requests.push(JSON.parse(text));
    const [status, body, headers = {}] = answer();
    response.writeHead(status, { "content-type": "application/json", ...headers }).end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { requests, url: `http://127.0.0.1:${server.address().port}/mcp/server-key/claim` };
}

async function prepared(ctx) {
  const result = await ctx.run("prepare", "--env", "backend/.env");
  assert.equal(result.code, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  return { ...output, result, verifier: JSON.parse(fs.readFileSync(output.state_file, "utf8")).verifier };
}

const claimArgs = (state, url) => ["claim", "--state", state.state_file, "--claim-id", "claim-1", "--claim-url", url];

function assertRejected(result, code, pattern) {
  assert.equal(result.code, 1);
  assert.equal(result.stdout, "");
  const error = JSON.parse(result.stderr);
  assert.equal(error.error, code);
  if (pattern) assert.match(error.message, pattern);
  return error;
}

function assertNoSecret(results, ...secrets) {
  for (const { stdout, stderr } of results) {
    for (const secret of secrets) assert.ok(!`${stdout}${stderr}`.includes(secret), "a secret was printed");
  }
}

test("prepare rejects a file that git does not ignore", async (t) => {
  const ctx = setup(t, { ignore: "" });
  assertRejected(await ctx.run("prepare", "--env", "backend/.env"), "unsafe_destination", /does not ignore/);
  assert.deepEqual(fs.readdirSync(ctx.temp), []);
});

test("prepare rejects a tracked file, also when it is in .gitignore", async (t) => {
  const ctx = setup(t);
  fs.writeFileSync(ctx.env, "A=1\n");
  execFileSync("git", ["add", "-f", "backend/.env"], { cwd: ctx.repo });
  assertRejected(await ctx.run("prepare", "--env", "backend/.env"), "unsafe_destination", /tracks/);
});

test("prepare rejects a symlink and a hard link", async (t) => {
  const ctx = setup(t);
  const other = path.join(ctx.base, "other");
  fs.writeFileSync(other, "");
  fs.symlinkSync(other, ctx.env);
  assertRejected(await ctx.run("prepare", "--env", "backend/.env"), "unsafe_destination", /symlink/);
  fs.rmSync(ctx.env);
  fs.linkSync(other, ctx.env);
  assertRejected(await ctx.run("prepare", "--env", "backend/.env"), "unsafe_destination", /one link/);
});

test("prepare rejects paths outside the repository", async (t) => {
  const ctx = setup(t);
  fs.symlinkSync(ctx.temp, path.join(ctx.repo, "linked"));
  for (const target of ["../.env", "linked/.env"]) {
    assertRejected(await ctx.run("prepare", "--env", target), "unsafe_destination", /outside/);
  }
});

test("prepare rejects an example file", async (t) => {
  const ctx = setup(t, { ignore: ".env*\n" });
  assertRejected(await ctx.run("prepare", "--env", ".env.example"), "unsafe_destination", /example/);
});

test("prepare rejects an existing key and does not print it", async (t) => {
  const ctx = setup(t);
  for (const line of [`WHISPERR_API_KEY=${KEY}`, `export WHISPERR_API_KEY = "${KEY}"`]) {
    fs.writeFileSync(ctx.env, `A=1\n${line}\n`);
    const result = await ctx.run("prepare", "--backend-dir", "backend");
    assertRejected(result, "already_configured");
    assertNoSecret([result], KEY);
  }
});

test("prepare then claim writes the key and prints no secret", async (t) => {
  const ctx = setup(t);
  const example = path.join(ctx.repo, "backend", ".env.example");
  fs.writeFileSync(ctx.env, "# keep\nA=1\nOLD_WHISPERR_API_KEY=x", { mode: 0o644 });
  fs.writeFileSync(example, "A=\n");
  const server = await claimServer(t);

  const state = await prepared(ctx);
  assert.deepEqual(Object.keys(JSON.parse(state.result.stdout)), ["code_challenge", "state_file", "env_path"]);
  assert.equal(state.env_path, ctx.env);
  assert.equal(state.code_challenge, createHash("sha256").update(state.verifier).digest("base64url"));
  assert.equal(Buffer.from(state.verifier, "base64url").length, 32);
  assert.equal(fs.statSync(state.state_file).mode & 0o777, 0o600);
  assert.ok(state.state_file.startsWith(ctx.temp));

  const result = await ctx.run(...claimArgs(state, server.url));
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.deepEqual(JSON.parse(result.stdout), {
    ok: true,
    destination: ctx.env,
    key_id: "key-1",
    environment_variable: "WHISPERR_API_KEY",
  });
  assert.deepEqual(server.requests, [{ claim_id: "claim-1", code_verifier: state.verifier }]);
  assert.equal(fs.readFileSync(ctx.env, "utf8"), `# keep\nA=1\nOLD_WHISPERR_API_KEY=x\nWHISPERR_API_KEY=${KEY}\n`);
  assert.equal(fs.statSync(ctx.env).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(example, "utf8"), "A=\nWHISPERR_API_KEY=\n");
  assert.deepEqual(fs.readdirSync(ctx.temp), []);
  assertNoSecret([state.result, result], KEY, state.verifier);
});

test("claim creates a missing env file and leaves an existing example line", async (t) => {
  const ctx = setup(t);
  const example = path.join(ctx.repo, "backend", ".env.example");
  fs.writeFileSync(example, "WHISPERR_API_KEY=your-key\n");
  const server = await claimServer(t);
  const result = await ctx.run(...claimArgs(await prepared(ctx), server.url));
  assert.equal(result.code, 0, result.stderr);
  assert.equal(fs.readFileSync(ctx.env, "utf8"), `WHISPERR_API_KEY=${KEY}\n`);
  assert.equal(fs.statSync(ctx.env).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(example, "utf8"), "WHISPERR_API_KEY=your-key\n");
});

test("claim checks the file again before it uses the claim", async (t) => {
  const ctx = setup(t);
  const server = await claimServer(t);
  const state = await prepared(ctx);
  fs.writeFileSync(path.join(ctx.repo, ".gitignore"), "");
  assertRejected(await ctx.run(...claimArgs(state, server.url)), "unsafe_destination", /does not ignore/);
  assert.equal(server.requests.length, 0);
});

test("claim does not write when the file becomes unsafe during the request", async (t) => {
  const ctx = setup(t);
  const server = await claimServer(t, () => {
    fs.writeFileSync(path.join(ctx.repo, ".gitignore"), "");
    return [200, { api_key: KEY, key_id: "key-1" }];
  });
  const result = await ctx.run(...claimArgs(await prepared(ctx), server.url));
  assert.equal(assertRejected(result, "write_failed", /Revoke/).key_id, "key-1");
  assert.ok(!fs.existsSync(ctx.env));
  assertNoSecret([result], KEY);
});

test("a refused claim writes nothing and prints only the error code", async (t) => {
  const ctx = setup(t);
  const state = await prepared(ctx);
  const server = await claimServer(t, () => [410, { error: "claim_expired", message: `${KEY} ${state.verifier}` }]);
  const result = await ctx.run(...claimArgs(state, server.url));
  assertRejected(result, "claim_expired");
  assertNoSecret([result], KEY, state.verifier);
  assert.ok(!fs.existsSync(ctx.env));
  assert.ok(!fs.existsSync(state.state_file));
});

test("claim keeps the state after a server outage", async (t) => {
  const ctx = setup(t);
  const state = await prepared(ctx);
  const server = await claimServer(t, () => [503, {}]);
  assertRejected(await ctx.run(...claimArgs(state, server.url)), "claim_failed");
  assert.ok(fs.existsSync(state.state_file));
});

test("claim rejects a key with a line break", async (t) => {
  const ctx = setup(t);
  const server = await claimServer(t, () => [200, { api_key: `${KEY}\nEVIL=1`, key_id: "key-1" }]);
  const result = await ctx.run(...claimArgs(await prepared(ctx), server.url));
  assertRejected(result, "claim_failed");
  assertNoSecret([result], KEY);
  assert.ok(!fs.existsSync(ctx.env));
});

test("claim sends the verifier only to Whisperr and follows no redirect", async (t) => {
  const ctx = setup(t);
  const state = await prepared(ctx);
  for (const url of ["https://example.com/claim", "http://api.whisperr.net/claim", "https://whisperr.net.example.com/"]) {
    assertRejected(await ctx.run(...claimArgs(state, url)), "usage");
  }
  const target = await claimServer(t);
  const server = await claimServer(t, () => [307, {}, { location: target.url }]);
  assertRejected(await ctx.run(...claimArgs(state, server.url)), "claim_failed");
  assert.equal(target.requests.length, 0);
});

test("claim rejects a state file that others can read", async (t) => {
  const ctx = setup(t);
  const state = await prepared(ctx);
  fs.chmodSync(state.state_file, 0o644);
  const server = await claimServer(t);
  assertRejected(await ctx.run(...claimArgs(state, server.url)), "unsafe_state");
  assert.equal(server.requests.length, 0);
});
