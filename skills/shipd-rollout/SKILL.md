---
name: shipd-rollout
description: Inspect, target, publish, or roll back shipd flags for a scoped rollout. Use MCP for dashboard-owned targeting and flag drafts, and config sync for code-owned targeting.
---

# Operate a shipd flag rollout

Use the connected shipd MCP tools when available. Discover their actual schemas; tool names can have a client-specific prefix. The reference is https://docs.useshipd.com/reference/mcp and connection setup is https://docs.useshipd.com/operations/connect-an-agent. If the connection is missing, give setup instructions and continue local preparation; do not pretend a remote change occurred.

## Establish the target and change

Resolve organization, project, flag, and flag environment from the user's request and resource reads (`project_list`, `environment_list`, `flag_list`, `flag_get`, `flag_listEnvironmentStates`). Check the flag environment's production status and how the application deployment uses it. Reuse an existing flag when appropriate. Resolve ambiguous targets before writes while continuing read-only investigation.

Read the current definition and environment state. Identify the intended audience, fallthrough, enabled state, rule ordering, and any existing draft. Preserve unrelated rules and do not publish someone else's draft as a side effect. Use stable evaluation identities for sticky percentage targeting; consult https://docs.useshipd.com/flags/percentage-rollouts before constructing a rollout rule. Do not assume an enabled flag serves true: targeting and fallthrough determine the result.

Use the user's existing authorization for the requested environment and exposure. A request to implement a feature alone does not authorize enabling it in production. Honor shipd's permissions and approval policies; do not change production status or policies to get around a rejected operation.

## Save, publish, verify

Check `targetingOwned` on the selected environment state before changing exposure. For code-owned targeting, edit the effective `targeting` block in the owning config and review `shipd diff --project <project> --env <environment>` for both targeting and project-wide definition changes. Run `shipd push --project <project> --env <environment>` when authorized. Code targeting publishes on push when policy allows. If an approval is required, follow the review and publication flow. See [Targeting sync](https://docs.useshipd.com/reference/cli#targeting-sync).

For dashboard-owned targeting, use the appropriate discovered tool, such as `flag_updateEnvironment` or `flag_toggleEnvironment`, with the observed environment-state `expectedVersion`. Definition updates affect every environment. Check `definitionLocked` in `flag_list` and use config sync for locked definitions. Otherwise `flag_update` uses the definition version.

Every logical mutation needs a unique printable, space-free `idempotencyKey`. Retry uncertain requests with the same key and identical input. A stale version requires a fresh read, a revised proposal, and a new key; do not blindly replay an old patch over new state. If an outcome remains in progress, reconcile state and `mcp_history` before another mutation. Replay records last seven days; reconcile before retrying beyond that window.

For saved drafts, reread `flag_listEnvironmentStates`. Publish only the intended ready drafts through `flag_publishEnvironments`, supplying each current `expectedVersion` and an idempotency key. For `pending_approval`, return the dashboard review link and use `mcp_approvalStatus` when checking status. A human reviewer approves in the dashboard. A `needs_review` draft needs a fresh review of the desired change against current state. A `legacy_draft` under code ownership can be discarded from **Across environments** when authorized.

Read back the environment state after an applied change and distinguish saved, pending, and published state. SDK propagation is asynchronous through snapshots, streaming, and polling; a successful control-plane write alone does not prove application exposure.

## Observe and revert within scope

Use available `evaluationFact_list`, `evaluationFact_byRule`, and `evaluationFact_projectSummary` for evaluation diagnostics. Evaluation counts do not establish application health or product success. If Sentry, Axiom, PostHog, or another source is connected and relevant, inspect signals for the correct environment, deployed version, time window, and exposed cohort.

Advance only within the user's authorized stages and health criteria. Without sufficient telemetry, report the gap and hold further progression. This skill does not supply a durable background controller; do not promise monitoring after the agent session ends.

For an authorized rollback, restore the known control behavior through config sync for code-owned targeting or MCP for dashboard-owned targeting. Follow the same version, approval, and publication checks. Confirm what disabling the flag actually serves before choosing it. Handle any required reversal of application side effects separately within the user's scope.

Report the exact target, before/after exposure, publication or approval state, verification evidence, and remaining rollout or rollback steps. Never report a rollout healthy based only on a successful publish.
