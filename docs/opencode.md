---
title: "OpenCode"
description: "Run and record OpenCode in a sandbox."
---

RayTrace supports **OpenCode** (`@opencode/cli`) in sandboxes and trace recording, over both of its wire formats.

## Launching in a Sandbox

```sh
raytrace sandbox create --local --agent opencode
raytrace connect --opencode
```

`AGENTS.opencode` (`src/agents.mjs`) starts `opencode --auto` inside the sandbox container, where `@opencode/cli` is installed alongside Claude Code, Codex, and Gemini CLI (`worker/sandbox/agents.json` & `worker/sandbox/Dockerfile`, pinned by `OPENCODE_VERSION`). Note: we pin `@opencode/cli` rather than the older `opencode-ai` package name found in some docs — on npm, `@opencode/cli` is published by OpenCode's maintainer and points at the project's current repository.

## Model Calls

`mechanics.py` writes OpenCode's system config (`/etc/opencode/opencode.json`, root-owned, which a project file cannot widen) with two providers that both point at this machine's sandbox bridge:

- `raytace` (`@ai-sdk/openai-compatible`, using `OPENAI_API_KEY`) — OpenAI Chat Completions, the format `proxy/chat-completions.mjs` normalizes;
- `raytace-anthropic` (`@ai-sdk/anthropic`, using `ANTHROPIC_API_KEY`) — the Messages format, which the proxy routes to Anthropic.

Following the Gemini bridge design, the sandbox token (`/home/node/.raytace/sandbox-token`) travels in the URL path (`/raytace/opencode/<token>/v1`, set in `/etc/opencode/opencode.json` by `set_token()` and exported as `OPENAI_BASE_URL` / `ANTHROPIC_BASE_URL` in `shell()` for `--opencode`), while the user signs in to their model provider inside the sandbox and OpenCode sends their provider key untouched. `proxy/sandbox-bridge.mjs` accepts `/raytace/opencode/<token>/v1/{models,responses,chat/completions,messages}`, resolves the sandbox from the URL token, strips client `x-raytace-*` headers, stamps the session headers, and forwards the provider credential to the host proxy.

The RayTrace provider's model list is read from the configured upstream when a sandbox is created or reconnected. Only chat models that support OpenAI Chat Completions are shown; the `raytace/raytace` alias and its default remain available. If the catalog cannot be read, the picker falls back to that alias. Reconnect to refresh the list. Free and contributor Go models are shown when they use Chat Completions; Responses-only models are not part of this provider. Signing in directly with `/connect` still uses OpenCode's built-in provider, whose calls bypass this proxy and are not recorded.

A local RayTrace plugin refreshes the picker at OpenCode startup using the sandbox's API key, so the list reflects models available to that key. Chat Completions models appear under `RayTrace`; Responses API models appear under `RayTrace (Responses)`. They stay in their own provider sections, so their names are the same as the upstream model names. The `Default` model in each group keeps the original `raytace/raytace` fallback. All compatible models are included regardless of price — free, contributor, or paid. The plugin falls back to the config list if the catalog cannot be read. For key-scoped results, the key must be in `OPENCODE_API_KEY` or `OPENAI_API_KEY` in the sandbox. The plugin reads the bridge URL from `OPENAI_BASE_URL` when present, or from the generated config otherwise.

## Trace & Tool-Call Recording

`proxy/opencode-adapter.mjs` normalizes either wire format into RayTrace's trace shape. OpenCode's own tool names (`bash`, `read`, `write`, `edit`, `patch`, `grep`, `glob`, `list`, `webfetch`, `task`) are kept as sent, and `proxy/call-category.mjs` and `src/file-policy.mjs` classify them, so a trace shows the call the agent made and runtime attribution and file-policy checks work identically.

A chat response's `tool_calls` and a Messages response's `tool_use` blocks (or their streamed deltas) become `function_call` items, which is what `agent_tool_calls` rows are made from; a tool result the agent sends back is recorded as that call's report, never as evidence of its own.

## Using an OpenCode Go key

A Go subscription key (`oc_sk_…`) pays for Go's own model catalog, not OpenAI's, so the proxy's native OpenAI upstream has to point at Go's OpenAI-compatible endpoint and the sandbox's placeholder model (`raytace`) has to become a real Go model ID. Both are host-side proxy settings — the sandbox config and your key stay as they are:

```sh
# On the host running the proxy, in ~/.raytrace/config.env:
RAYTACE_OPENAI_UPSTREAM=https://opencode.ai/inference/go/openai
RAYTACE_OPENAI_MODEL=deepseek-v4.1-flash   # any ID from https://opencode.ai/inference/go/v1/models
```

In native mode, `RAYTACE_OPENAI_UPSTREAM` is the host proxy's OpenAI-format upstream for every client, not just this sandbox. Its request headers are forwarded too, so Codex, OpenAI SDKs, and other OpenAI-format clients using this proxy will also send their OpenAI credentials to that URL. Use a separate proxy/home for Go if those clients share the machine.

These settings are read when the proxy starts. Put them in `~/.raytrace/config.env`, then run `raytrace stop && raytrace start`; exporting them after a proxy is already running has no effect.

In the sandbox, the `raytace` provider accepts a key from `OPENCODE_API_KEY` (what `/connect` stores) or `OPENAI_API_KEY`; the first one set wins. `/connect` also works for direct OpenCode Go use, but those calls go straight to Go and are not recorded by RayTrace. For recorded runs, select `raytace/raytace` with the key in either variable:

```sh
export OPENCODE_API_KEY=oc_sk_...   # or OPENAI_API_KEY
opencode            # default model raytace/raytace (`--auto` when launched via raytrace connect)
```

Only requests whose model is exactly the placeholder `raytace` are rewritten, and only in native (non-OpenRouter) mode; real model names pass through untouched. OpenCode sends the session headers Go requires on every model request, including through custom providers, and the bridge relays them to the proxy unchanged. The `raytace-anthropic` provider is for Anthropic's wire format and needs a real Anthropic key and model ID; a Go key does not work there.
