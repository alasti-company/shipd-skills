import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const source = process.argv.includes("--public") ? "alasti-company/shipd-skills" : repo;
const dir = mkdtempSync(join(tmpdir(), "shipd-skills-"));
const home = join(dir, "home");
const ts = join(dir, "typescript");
const go = join(dir, "go");
const env = {
  PATH: process.env.PATH,
  HOME: home,
  CI: "true",
  DISABLE_TELEMETRY: "1",
  DO_NOT_TRACK: "1",
  GOFLAGS: "-modcacherw",
  GOWORK: "off",
  GOPROXY: "https://proxy.golang.org",
  GOTELEMETRY: "off",
  GOTOOLCHAIN: "local",
  npm_config_audit: "false",
  npm_config_ignore_scripts: "true",
  npm_config_registry: "https://registry.npmjs.org",
};

function run(cwd, command, args, capture = false) {
  return execFileSync(command, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    timeout: 120_000,
  });
}

function codeBlock(markdown, language) {
  const fence = "```";
  const block = markdown.match(new RegExp(`^${fence}${language}\n([\\s\\S]*?)^${fence}$`, "m"));
  assert.ok(block, `Missing ${language} example in the installed feature-flags skill`);
  return block[1];
}

try {
  for (const path of [home, ts, go]) mkdirSync(path);
  run(ts, "git", ["init", "-q"]);
  run(ts, "npx", ["--yes", "skills@latest", "add", source, "--agent", "codex", "--yes"]);

  const installed = {};
  for (const name of ["shipd-feature-flags", "shipd-ci", "shipd-rollout"]) {
    const file = join("skills", name, "SKILL.md");
    installed[name] = readFileSync(join(ts, ".agents", file), "utf8");
    assert.ok(
      !installed[name].includes("github.com/alasti-company/useshipd.com/sdks/go"),
      `${name} references the deprecated Go module`,
    );
    assert.ok(
      installed[name] === readFileSync(join(repo, file), "utf8"),
      `${name} differs from checkout`,
    );
  }

  const feature = installed["shipd-feature-flags"];
  const generate = codeBlock(feature, "bash").trim().split(/\s+/);
  assert.deepEqual(generate, [
    "npx",
    "--yes",
    "--package",
    "@shipdit/cli",
    "shipd",
    "types",
    "gen",
  ]);

  writeFileSync(join(ts, "package.json"), '{"private":true,"type":"module"}\n');
  writeFileSync(join(ts, "shipd.config.ts"), codeBlock(feature, "ts"));
  run(ts, "npm", [
    "install",
    "--no-audit",
    "--no-fund",
    "@shipdit/cli@latest",
    "shipdit@latest",
    "typescript@latest",
    "react@19",
    "@types/react@19",
    "@types/node@24",
  ]);
  for (const name of ["@shipdit/cli", "shipdit"]) {
    const { version } = JSON.parse(
      readFileSync(join(ts, "node_modules", name, "package.json"), "utf8"),
    );
    console.log(`${name}@${version}`);
  }

  // Help checks the sync commands without invoking a control-plane operation.
  const shipd = join(ts, "node_modules/.bin/shipd");
  const helpFlags = (command) =>
    new Set(run(ts, shipd, [command, "--help"], true).match(/--[a-z-]+/g));
  const flagsByCommand = { diff: helpFlags("diff"), push: helpFlags("push") };
  for (const markdown of Object.values(installed)) {
    for (const [, command, args] of markdown.matchAll(/`shipd (diff|push) ([^`\n]+)`/g)) {
      for (const flag of args.match(/--[a-z-]+/g) ?? []) {
        assert.ok(flagsByCommand[command].has(flag), `${command} no longer supports ${flag}`);
      }
    }
  }
  const cliFloor = feature.match(/`@shipdit\/cli` (\d+\.\d+\.\d+) or later/)?.[1];
  assert.ok(cliFloor, "Missing the --all-environments CLI version floor");
  const floorHelp = run(
    ts,
    "npx",
    ["--yes", "--package", `@shipdit/cli@${cliFloor}`, "shipd", "diff", "--help"],
    true,
  );
  assert.match(floorHelp, /--all-environments/);
  console.log(`@shipdit/cli@${cliFloor} supports diff --all-environments`);

  run(ts, generate[0], generate.slice(1));
  copyFileSync(resolve(repo, "tests/evaluate.test.ts"), join(ts, "evaluate.test.ts"));
  run(ts, join(ts, "node_modules/.bin/tsc"), [
    "--noEmit",
    "--strict",
    "--skipLibCheck",
    "--types",
    "node",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "shipd.config.ts",
    "evaluate.test.ts",
  ]);
  run(ts, process.execPath, ["--test", "evaluate.test.ts"]);

  const goConfig = codeBlock(feature, "go");
  assert.match(goConfig, /^package main$/m);
  writeFileSync(join(go, "shipd.config.go"), goConfig.replace(/^package main$/m, "package checkout"));
  run(go, "go", ["mod", "init", "example.com/checkout"]);
  run(go, "go", ["get", "github.com/alasti-company/shipd-go@latest"]);
  run(go, generate[0], generate.slice(1));
  writeFileSync(
    join(go, "checkout.go"),
    `package checkout

import (
  "example.com/checkout/internal/flags"
  shipd "github.com/alasti-company/shipd-go"
)

var _ func(*shipd.Client, shipd.EvaluationContext) bool = flags.NewCheckout
`,
  );
  run(go, "go", ["mod", "tidy"]);
  run(go, "go", ["build", "./..."]);
  console.log(
    `Fresh ${source === repo ? "candidate" : "public"} install, TypeScript evaluation and Go build passed`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
