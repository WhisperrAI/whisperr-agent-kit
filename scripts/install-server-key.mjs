#!/usr/bin/env node
/**
 * Put a Whisperr server key in a git-ignored local env file.
 * The key and the PKCE verifier never go to stdout, stderr or the command line.
 *
 *   node install-server-key.mjs prepare --env backend/.env
 *   node install-server-key.mjs claim --state <state_file> --claim-id <id>
 *
 * Run it from inside the repository. Needs Node 20 or later and git. No packages.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const VARIABLE = "WHISPERR_API_KEY";
const CLAIM_URL = "https://api.whisperr.net/mcp/server-key/claim";
const STATE_DIR_PREFIX = "whisperr-server-key-";
const ASSIGNMENT = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${VARIABLE}[ \\t]*[=:]`, "m");

/** An error whose message is safe to print. */
class InstallError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}
const fail = (code, message, details) => {
  throw new InstallError(code, message, details);
};

function git(cwd, ...args) {
  // GIT_DIR and similar variables must not point the checks at another repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  try {
    return { status: 0, stdout: execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) };
  } catch (error) {
    return { status: typeof error.status === "number" ? error.status : -1, stdout: "" };
  }
}

function repoRoot(dir) {
  const { status, stdout } = git(dir, "rev-parse", "--show-toplevel");
  const root = stdout.replace(/\r?\n$/, "");
  if (status !== 0 || !root) fail("unsafe_destination", "Not inside a git repository.");
  return fs.realpathSync(root);
}

const isInside = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

function lstat(file) {
  return fs.lstatSync(file, { throwIfNoEntry: false });
}

function checkRegularFile(stat, name) {
  if (stat.isSymbolicLink()) fail("unsafe_destination", `${name} is a symlink.`);
  if (!stat.isFile() || stat.nlink > 1) fail("unsafe_destination", `${name} is not a plain file with one link.`);
}

function checkNoKey(text) {
  if (ASSIGNMENT.test(text)) {
    fail("already_configured", `The env file already has a ${VARIABLE} line. Keep that key. If the line is empty, remove it and run again.`);
  }
}

/** Check the env file. Returns its real path. Runs before the claim and again before the write. */
function checkDestination(envPath, root) {
  const name = path.basename(envPath);
  if (!/^\.env(\.[\w-]+)*$/.test(name) || /\.(example|sample|template|dist)$/.test(name)) {
    fail("unsafe_destination", "The destination must be a .env file, not an example file.");
  }
  let dir;
  try {
    dir = fs.realpathSync(path.dirname(path.resolve(envPath)));
  } catch {
    fail("unsafe_destination", "The folder of the env file does not exist.");
  }
  if (!isInside(root, dir)) fail("unsafe_destination", "The env file is outside this repository.");
  repoRoot(dir);

  const file = path.join(dir, name);
  const stat = lstat(file);
  if (stat) checkRegularFile(stat, name);

  const tracked = git(dir, "ls-files", "--error-unmatch", "--", name).status;
  if (tracked === 0) fail("unsafe_destination", `Git tracks ${name}. A key must not go into a tracked file.`);
  if (tracked !== 1) fail("unsafe_destination", "Git could not check if the env file is tracked.");
  const ignored = git(dir, "check-ignore", "-q", "--", name).status;
  if (ignored === 1) fail("unsafe_destination", `Git does not ignore ${name}. Add it to .gitignore first.`);
  if (ignored !== 0) fail("unsafe_destination", "Git could not check if the env file is ignored.");

  try {
    fs.accessSync(stat ? file : dir, fs.constants.R_OK | fs.constants.W_OK);
  } catch {
    fail("unsafe_destination", "The env file is not writable.");
  }
  if (stat) checkNoKey(fs.readFileSync(file, "utf8"));
  return file;
}

function prepare({ env, "backend-dir": backendDir }) {
  if (Boolean(env) === Boolean(backendDir)) fail("usage", "Pass --env <path> or --backend-dir <dir>.");
  const root = repoRoot(process.cwd());
  const envPath = checkDestination(env ?? path.join(backendDir, ".env"), root);

  const temp = fs.realpathSync(tmpdir());
  if (isInside(root, temp)) fail("unsafe_state", "The temp folder is inside the repository. Set TMPDIR to another folder.");
  const verifier = randomBytes(32).toString("base64url");
  const stateFile = path.join(fs.mkdtempSync(path.join(temp, STATE_DIR_PREFIX)), "state.json");
  fs.writeFileSync(stateFile, JSON.stringify({ verifier, env_path: envPath, repo_root: root }), { mode: 0o600, flag: "wx" });
  return {
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    state_file: stateFile,
    env_path: envPath,
  };
}

function readState(stateFile) {
  const file = path.resolve(stateFile);
  const stat = lstat(file);
  const ours = path.basename(file) === "state.json" && path.basename(path.dirname(file)).startsWith(STATE_DIR_PREFIX);
  if (!stat || !ours) fail("unsafe_state", "State file not found. Run prepare again.");
  checkRegularFile(stat, "The state file");
  if (process.platform !== "win32" && ((stat.mode & 0o077) !== 0 || stat.uid !== process.getuid())) {
    fail("unsafe_state", "Other users can open the state file. Run prepare again.");
  }
  let state;
  try {
    state = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    // Handled below: never print the content.
  }
  if (![state?.verifier, state?.env_path, state?.repo_root].every((value) => typeof value === "string" && value)) {
    fail("unsafe_state", "The state file is damaged. Run prepare again.");
  }
  return { ...state, file };
}

function deleteState(file) {
  fs.rmSync(file, { force: true });
  try {
    fs.rmdirSync(path.dirname(file));
  } catch {
    // The folder holds no secret.
  }
}

/** The verifier goes only to Whisperr over HTTPS, or to this machine for tests. */
function checkClaimUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("usage", "--claim-url is not a URL.");
  }
  const whisperr = url.protocol === "https:" && url.hostname.endsWith(".whisperr.net");
  const local = url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!whisperr && !local) fail("usage", "--claim-url must be an https://*.whisperr.net URL.");
  return url;
}

async function redeem(url, claimId, state) {
  let response;
  let body;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ claim_id: claimId, code_verifier: state.verifier }),
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    body = await response.json().catch(() => null);
  } catch {
    fail("claim_failed", "No answer from Whisperr. Check the network, then run claim again within five minutes.");
  }
  if (!response.ok) {
    // The server can answer again after a rate limit or an outage. Any other refusal is final.
    if (response.status !== 429 && response.status < 500) deleteState(state.file);
    const known = typeof body?.error === "string" && /^[a-z_]{1,40}$/.test(body.error);
    fail(known ? body.error : "claim_failed", `Whisperr refused the claim (HTTP ${response.status}).`);
  }
  deleteState(state.file);
  const keyId = typeof body?.key_id === "string" && /^(?!wrk_)[\w-]{1,128}$/.test(body.key_id) ? body.key_id : null;
  if (!keyId || typeof body.api_key !== "string" || !/^wrk_[\w-]{8,256}$/.test(body.api_key)) {
    fail("claim_failed", "Whisperr sent an answer without a valid key. Revoke the new key in Settings → API keys.", { key_id: keyId });
  }
  return { key: body.api_key, keyId };
}

/** Append one line. Existing lines stay as they are. */
function appendLine(file, value, secret) {
  const { O_RDWR, O_APPEND, O_CREAT, O_NOFOLLOW = 0 } = fs.constants;
  const fd = fs.openSync(file, O_RDWR | O_APPEND | O_NOFOLLOW | (secret ? O_CREAT : 0), 0o600);
  try {
    const stat = fs.fstatSync(fd);
    checkRegularFile(stat, path.basename(file));
    const text = fs.readFileSync(fd, "utf8");
    checkNoKey(text);
    if (secret) fs.fchmodSync(fd, 0o600);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    try {
      fs.writeFileSync(fd, `${text && !text.endsWith("\n") ? eol : ""}${VARIABLE}=${value}${eol}`);
      fs.fsyncSync(fd);
    } catch (error) {
      fs.ftruncateSync(fd, stat.size);
      throw error;
    }
  } finally {
    fs.closeSync(fd);
  }
}

function updateExample(dir) {
  const file = path.join(dir, ".env.example");
  const stat = lstat(file);
  if (!stat) return;
  try {
    checkRegularFile(stat, ".env.example");
    if (!ASSIGNMENT.test(fs.readFileSync(file, "utf8"))) appendLine(file, "", false);
  } catch {
    process.stderr.write(`warning: could not add ${VARIABLE}= to .env.example\n`);
  }
}

async function claim({ state: stateFile, "claim-id": claimId, "claim-url": claimUrl = CLAIM_URL }) {
  if (!stateFile || !claimId) fail("usage", "Pass --state <state_file> and --claim-id <id>.");
  const url = checkClaimUrl(claimUrl);
  const state = readState(stateFile);
  // Check before the claim is used up, and again just before the write.
  checkDestination(state.env_path, state.repo_root);
  const { key, keyId } = await redeem(url, claimId, state);
  try {
    if (checkDestination(state.env_path, state.repo_root) !== state.env_path) {
      fail("unsafe_destination", "The env file moved.");
    }
    appendLine(state.env_path, key, true);
  } catch (error) {
    const reason = error instanceof InstallError ? error.message : "The env file could not be written.";
    fail("write_failed", `${reason} The key was not saved. Revoke it in Settings → API keys, then start again.`, { key_id: keyId });
  }
  updateExample(path.dirname(state.env_path));
  return { ok: true, destination: state.env_path, key_id: keyId, environment_variable: VARIABLE };
}

const COMMANDS = {
  prepare: [prepare, ["env", "backend-dir"]],
  claim: [claim, ["state", "claim-id", "claim-url"]],
};

try {
  const [name, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(COMMANDS, name ?? "")) fail("usage", "Use: prepare or claim.");
  const [run, names] = COMMANDS[name];
  let values;
  try {
    ({ values } = parseArgs({ args, options: Object.fromEntries(names.map((option) => [option, { type: "string" }])) }));
  } catch {
    fail("usage", `Options for ${name}: ${names.map((option) => `--${option}`).join(", ")}.`);
  }
  process.stdout.write(`${JSON.stringify(await run(values))}\n`);
} catch (error) {
  // An unexpected error can quote file or response content, so print no detail.
  const safe = error instanceof InstallError ? error : new InstallError("internal_error", "The installer failed.");
  process.stderr.write(`${JSON.stringify({ ok: false, error: safe.code, message: safe.message, ...safe.details })}\n`);
  process.exitCode = 1;
}
