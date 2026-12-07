---
name: shipd-feature-flags
description: Implement features behind shipd flags, including definitions, typed SDK evaluation, and fallback behavior. Use when adding a feature to an app that uses shipd or when asked to introduce shipd feature flags.
---

# Implement a feature with shipd

Deliver the requested feature behind a flag with a working existing-behavior path. A coding request authorizes local implementation; use the user's release instructions to determine whether remote changes are also in scope.

## Discover the integration

Inspect the app's flag definitions, generated types, SDK initialization, and nearby flag checks. Reuse its existing client and conventions. Locate `shipd.config.ts` or `shipd.config.go` and `.shipd/config.json`; in a monorepo, identify the owning application before choosing a config. Do not replace an existing flag provider without being asked.

Choose by where the flag check runs. In a [Next.js](https://docs.useshipd.com/sdks/nextjs) app, apply the server and browser rows to their respective modules.

| Runtime | Import | SDK key |
| --- | --- | --- |
| [Node.js and server TypeScript](https://docs.useshipd.com/sdks/node) | `shipdit` | `shipd_sdk_server_…` in a server-only secret |
| [Browser](https://docs.useshipd.com/sdks/browser) | `shipdit/client` | `shipd_sdk_client_…` for the browser bundle |
| [React client components](https://docs.useshipd.com/sdks/react) | `shipdit/client` and hooks from `shipdit/client/react` | `shipd_sdk_client_…` for the browser bundle |
| [Go server](https://docs.useshipd.com/sdks/go) | `github.com/alasti-company/shipd-go` | `shipd_sdk_server_…` in a server-only secret |

Keep server SDK keys and management credentials out of frontend code and public environment variables. See [SDK and management keys](https://docs.useshipd.com/concepts/keys).

## Define and gate

Add a descriptive flag key to the existing definitions. For a boolean feature release, start with `default: false` and preserve the old behavior when false. For variants, use an explicit control value. In a new TypeScript project, add `shipdit` with your package manager and export the definitions from `shipd.config.ts`.

```ts
import { defineFlags } from "shipdit/config";

export default defineFlags({
  "new-checkout": {
    type: "boolean",
    default: false,
    description: "Enable the redesigned checkout flow",
  },
});
```

For Go, install the public module with `go get github.com/alasti-company/shipd-go`. Export `Config` in a self-contained `shipd.config.go` within the Go module. The example uses `package main` for a main package. In an existing directory, use the package name declared by its Go source files.

```go
package main

import "github.com/alasti-company/shipd-go/config"

var Config = config.ShipdConfig{
	"new-checkout": {
		Type:        "boolean",
		Default:     false,
		Description: "Enable the redesigned checkout flow",
	},
}
```

Merge into the existing config. From the owning project root, use its CLI runner to run `shipd types gen`. If the project has no runner, use the [released CLI](https://docs.useshipd.com/reference/cli):

```bash
npx --yes --package @shipdit/cli shipd types gen
```

This command reads local definitions and requires no shipd credentials, project link, or remote write. It defaults to `src/generated/flags.ts` for TypeScript and `internal/flags/flags_gen.go` for Go. Respect configured paths and commit the regenerated files alongside the definition. Pass `FlagDefinitions` to the TypeScript client or use the generated Go accessors. See [flag config](https://docs.useshipd.com/reference/config) and [type generation](https://docs.useshipd.com/config-as-code/types).

Preserve the flag's existing targeting ownership unless the task calls for a change. An explicit [`targeting` block](https://docs.useshipd.com/reference/config#targeting-in-code) takes ownership of enabled state, ordered rules, and fallthrough in each environment it is pushed to. Entries in `targeting.environments` replace the entire block for the matching environment slug. Unlisted environments use the base block. Removing `targeting` and pushing returns control of that environment to the dashboard. A push without `targeting` preserves existing rules and enabled state and can replace the selected environment's fallthrough with `default`.

## Evaluate and handle fallbacks

Gate the behavior at the appropriate boundary, including backend work when needed. Keep authorization checks in the application. Reuse a long-lived SDK client and supply the application's existing identity context for consistent targeting.

- **Server:** `shipdit` and the Go SDK evaluate locally against an environment snapshot with per-request context. Use the safe control value in SDK defaults for startup before a usable snapshot and for missing flags. Failed refreshes keep the last good snapshot. Follow the SDK's readiness and shutdown patterns. See [local evaluation](https://docs.useshipd.com/concepts/local-evaluation).
- **Browser:** `shipdit/client` requests evaluated values from `POST /sdk/v1/evaluate`. The edge applies targeting and returns only the requested values and reasons. Include the needed keys in `defaults` for the initial request and use safe control values for loading, missing or private flags, and new contexts. Failed refreshes can retain last good values for the same context. `identify()` and `reset()` clear previous values and request fresh ones. Only flags with `clientAvailable: true` can be evaluated this way. Use server evaluation for private flags or targeting based on verified identity. See [browser evaluation and client availability](https://docs.useshipd.com/sdks/browser#client-availability-and-evaluation).

## Verify and hand off

Verify both feature branches and fallback behavior with tests appropriate to the change. Run type checks and review generated output. If remote read access is available, inspect drift before proposing synchronization. Use `shipd diff --all-environments --project <project>` with `@shipdit/cli` 0.11.0 or later and project-wide read access. Use `--env <environment>` for a scoped review. Resolve flag environment slugs from the project because they may differ from deployment environment names.

Report the flag key, config and evaluation locations, fallback behavior, validation, and whether the flag exists only locally, is saved remotely, is a draft, is pending approval, or is published. Include the remaining activation step. Do not imply that merging or deploying code activates a flag.

Definition changes affect every environment. Each push applies targeting to the selected environment, where code-owned targeting can publish immediately when policy allows. See the [sync guide](https://docs.useshipd.com/config-as-code/sync) for publication and conflict behavior.
