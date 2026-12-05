---
name: shipd-ci
description: Set up or repair CI for shipd flag validation and config synchronization using the shipd CLI. Use when publishing flags on merge or checking flag drift in pull requests.
---

# Sync shipd flags through CI

Inspect the repository's CI provider, package manager, flag config, generated output, and existing deployment ordering. Extend its workflow rather than adding a parallel release system. Use the installed or pinned `@shipdit/cli`; verify command support with its help. Do not invent a `shipd ci` command: the supported workflow uses `types gen`, `diff`, and `push`.

Read https://docs.useshipd.com/config-as-code/ci and https://docs.useshipd.com/reference/cli for provider examples and current contracts. Follow these invariants:

- Select the intended project and flag environment scope explicitly. Set `SHIPD_API_URL` for hosted CI because an unconfigured runner defaults to localhost. Supply a service account token from CI secrets through `SHIPD_API_KEY`.
- Use separate read-only PR and write-on-main credentials. Tokens for push must be project-bound, not environment-bound, because definitions change project-wide. Use the documented scopes; production changes require production permission even for default-only changes.
- Flag configs execute code. Do not expose secrets to untrusted PR code, dependencies, or config imports. Use the provider's trusted review/environment gate before a credentialed job; do not use privileged fork workflows to execute PR code.
- Generate types and check that the configured generated output is tracked and unchanged. Run relevant application checks. Watch config dependencies as well as the entrypoint in path filters.
- On PRs, use `shipd diff --all-environments --exit-code --project <project>` to review the plan for every flag environment, including overrides. Use a CLI version that supports the option and a project-wide read credential with `flag:read` and `environment:read`. For a deliberately scoped review, use `--env <environment>` in place of `--all-environments`. With `--exit-code`, 0 means clean, 2 means drift to review, 4 means unlinked flags (legacy server behavior), and 1 means failure. Decide whether planned drift blocks merging and handle failures separately.
- On the authorized protected branch, serialize pushes for the project because definitions are shared. Run `shipd push --ci --json --project <project> --env <environment>` once for each approved target. Reserve `--force` and `--prune` for explicitly intended operations.
- On exit 3, fail the job and reconcile the conflict, preserving local edits before any pull. Exit 5 means some changes await approval and other changes may already have applied. Report that partial state. Inspect `drafts`, `approvalRequests`, and `outcome` in the JSON even on exit 0 to determine what still needs publication.

Publishing configuration and deploying application code are separate events. Keep new release flags on their safe control value until the required code is deployed. Explicit code-owned targeting publishes on push in the selected environment when policy allows, including production. In production, a fallthrough change from `default` without `targeting` saves a draft. Publish ready drafts through **Across environments** in the dashboard or through MCP after any required review. Verify published targeting before reporting a rollout as live.

Validate workflow syntax, shell exit handling, trigger paths, credential boundaries, and generated output checks without writing to a live environment just to test the workflow. Report files changed, required secret names and scopes, publication behavior, and any pending setup. Do not create credentials or change production configuration unless the task authorizes it.
