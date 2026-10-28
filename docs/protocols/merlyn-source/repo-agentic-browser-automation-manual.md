# Agentic Browser Automation Manual: Zero-to-Done in WXT

## 1. General Extension Browser Automation How-To
This section provides a high-level overview of how to perform in-browser UI automation and state testing for WXT Chrome extensions using Model Context Protocol (MCP) Chrome integration.

### Core Prerequisites
- **WXT Dev Server:** The WXT development server (`npm run dev`) must be configured to launch Chrome with the remote debugging port enabled. 
- **Configuration:** Ensure `wxt.config.ts` includes the `chromiumArgs: ['--remote-debugging-port=9222']` directive inside the `webExt` block.

### Connecting the MCP Chrome Automation
1. **Launch the Server:** Run `npm run dev` in the background.
2. **Verify Port:** Poll `http://127.0.0.1:9222/json/version` to confirm Chrome has fully launched.
3. **Discover Extension ID:** Fetch the raw Chrome targets via `curl -s http://127.0.0.1:9222/json` and parse the target URLs for `chrome-extension://<EXTENSION_ID>/`.
4. **Target the Extension Page:** Use the `new_page` MCP tool to navigate a dedicated tab to the extension's full-page URL (e.g., `chrome-extension://<EXTENSION_ID>/sidepanel.html`). This is essential because popup/sidepanel UI instances are transient; opening them as a primary tab ensures DOM stability for testing.
5. **Execute Modalities:**
   - *DOM State Modality:* Use `take_snapshot`, `evaluate_script`, `fill`, and `wait_for` to interact with the UI.
   - *Console Modality:* Use `list_console_messages` to verify telemetry and state changes without relying on visually observing transient states.
   - *Network Modality:* Use `list_network_requests` if you need to correlate network fetches against UI drops.

## 2. Bootstrap to Teardown: Exact User Path Step-By-Step
This is the exact sequence of steps taken to solve the Ollama Sidebar persistence, focus, and telemetry issues using evidence-based browser automation.

1. **Research & Codebase Discovery:**
   - Grepped codebase for keywords (`lastUsedModel`, `console.log`, `focus|blur|activeElement`) to locate the root causes.
   - Used `context7` with the WXT library to look up the correct `wxt.config.ts` configuration to open remote debugging.
2. **Drafting the Plan:**
   - Synthesized findings into an evidence-based plan incorporating strict Acceptance Criteria relying on MCP browser automation.
   - Added a "Disaster Recovery" constraint explicitly requiring external SoTA queries (via `web_search_exa`, `get_code_context_exa`, etc.) if blocked.
3. **Applying Code Modifications:**
   - Refactored `useLastUsedModel.ts` to defer state nullification.
   - Refactored `App.tsx` to stop `disabled` prop flickering during `probing` state.
   - Refactored `logger.ts` to flatten `console.info` logs, avoiding MV3 swallowed-log bugs.
4. **Bootstrapping the Dev Environment:**
   - Executed `npm run dev` as a background process.
   - Polled `http://127.0.0.1:9222/json/version` until Chrome became responsive.
5. **Bootstrapping the Browser Test Environment:**
   - Retrieved the Extension ID via `curl -s http://127.0.0.1:9222/json | grep chrome-extension`.
   - Used `new_page` to navigate to `chrome-extension://<EXTENSION_ID>/sidepanel.html`.
6. **Executing Tests & Gathering Evidence (DoD):**
   - **Task 3 (Telemetry):** Ran `list_console_messages` to verify standard, flattened logs were propagating without nested groupings.
   - **Task 1 & 2 (Persistence & Focus):** 
     - Used `fill` to change the select dropdown.
     - Used `evaluate_script` to focus the `<textarea>`.
     - Ran a `sleep 12` bash command to wait for the background network polling cycle.
     - Ran `evaluate_script` to verify `document.activeElement.tagName` remained "TEXTAREA".
     - Executed `navigate_page` with `type="reload"` to simulate closing/reopening.
     - Used `wait_for` on the text "Connected", then `take_snapshot` to prove the UI reloaded the correct `lastUsedModel` from IndexedDB.
7. **Teardown:**
   - Left the dev server running for manual user review. (If strict teardown is needed, locate the node background PID and kill it).

## 3. Annotated Run Logs (Accumulating Agent Experience)

### Run 1: Ollama Sidebar Fixes (2025-03-01)
- **Objective:** Fix state persistence, UI defocusing, and Service Worker logging in WXT sidepanel.
- **What Worked:**
  - Launching the background WXT dev server and curling the JSON port to find the extension ID was flawless. 
  - Using `new_page` to mount the sidepanel as a full browser tab is the absolute best way to manipulate transient extension UIs without them automatically closing.
  - Relying on `document.activeElement` within `evaluate_script` was a highly reliable way to test focus stealing issues.
- **What Didn't Work:**
  - Initial attempt to use `list_pages` right after starting the background server failed with a connection error because the Chrome process took a few seconds to spin up. 
  - `list_pages` by itself does not cleanly expose the Extension ID in a copy-pasteable way; raw JSON curl was necessary.
- **What I Would Have Done Differently:**
  - Insert a `sleep 3` immediately after launching `npm run dev` in the background, *before* attempting any MCP connections, to allow Chrome to bind to port 9222.
  - Explicitly capture the background Service Worker tab using `list_pages` to get background-specific logs instead of just targeting the sidepanel tab. 

### Run 2: Human-Time Latency and Streaming State Recovery (2025-03-01)
- **Objective:** Test 3 sequential chat prompts in the WXT Ollama sidepanel to observe 'human-time' latency and streaming state recovery.
- **What Worked:** 
  - Using `take_snapshot` sequentially perfectly visualized the DOM state transitions (from 'Send message' to 'Stop generation' and the blinking cursor `▋`).
  - The 'Stop generation' button successfully aborted the stalled requests and instantly recovered the UI state for the next prompt.
  - **Massive Success:** After waiting an extended "human-time" period, the 3rd prompt to a smaller model (`qwen3:0.6b`) *did* successfully wake up the local engine and stream a complete response to the UI. The UI flawlessly transitioned back to an idle, unlocked state!
- **What Didn't Work:** 
  - Using the `wait_for` tool with massive 30s/60s timeouts on heavy local models (like `deepseek-r1:7b`) caused the automation script to erroneously assume a permanent crash when the engine was merely experiencing extreme processing latency.
- **What I Would Have Done Differently:** 
  - I must trust the "Human-Time" latency rules I just wrote! Instead of assuming a backend crash because a 30-second `wait_for` timed out, I should have continued polling the DOM or extended the timeout to account for the immense local compute time required to spin up LLM weights.

### Run 3: Sidepanel Header Title Regression Coverage (2026-03-07)
- **Objective:** Verify the sidepanel reflects the active conversation title in the header and keeps that title synchronized after manual rename operations in the drawer.
- **What Worked:**
  - Rebuilding the extension first with `pnpm build:chrome`, then opening the unpacked extension via the existing Playwright harness, produced a stable verification loop for the sidepanel.
  - A clean profile plus `chrome-extension://<id>/sidepanel.html` remained the most reliable way to exercise conversation creation and drawer rename flows without transient UI teardown.
  - Failing the header-title assertion first was a useful regression anchor before the implementation changed the header layout.
- **What Didn't Work:**
  - Launching the Playwright test in parallel with the Chrome build created a false failure because `.output/chrome-mv3/manifest.json` did not exist yet.
  - The machine did not have the Playwright Chromium binary installed, so the first browser run failed until `pnpm exec playwright install chromium` completed.
  - A broad selector for `input[type="text"]` matched hidden settings inputs instead of the drawer rename field, which wasted a full timeout window.
- **What I Would Have Done Differently:**
  - Serialize the build and browser run instead of starting them together.
  - Treat browser-binary installation as a first-class prerequisite whenever using the local Playwright extension harness on a fresh machine.
  - Scope rename-field selectors to the conversation title value or drawer subtree immediately instead of relying on generic input selectors.

### Run 5: Merge Conflict Resolution (2026-03-06)
- **Objective:** Resolve merge conflicts between `development` and `feat/provider-expansion` branches.
- **What Worked:**
  - Auditing both branches to understand structural changes (e.g., `DbChatMessage` to `DbConversationItem`, Theming System, Multi-provider Settings).
  - Merging `version(5)` database migrations in `src/shared/db.ts` carefully to preserve both `themes` and `chatHistory` modifications.
  - Splicing new token tracking generic events into the stabilized `detectLocalCloudAuth` logic in `src/providers/ollama/index.ts`.
- **What Didn't Work:**
  - E2E tests failed post-merge due to heavy UI restructuring in `SettingsModal.tsx` and multi-provider contexts. The tests require a larger overhaul to adapt to the new multi-provider world.
- **What I Would Have Done Differently:**
  - Updated tests concurrently with UI component changes in feature branches, to avoid massive test debt during reconciliation.

### Run 6: Retrieve Page Content Signoff (2026-03-07)
- **Objective:** Verify the extension builds, the background script initializes the registry, and basic DOM extraction works in a real browser context.
- **What Worked:** 
  - Using a short CDP Node script over port 9222 successfully discovered the background service worker and verified `chrome.tabs.sendMessage` behaviors.
- **What Didn't Work:** 
  - The test completely FAILED. `retrieve_page_content` sends an `EXTRACT_CONTENT` message, but `entrypoints/content.ts` does not have a message listener implemented.
  - The script hung for 120s because `sw.evaluate` in Playwright hangs when awaiting `chrome.tabs.sendMessage` to a non-existent listener unless a timeout is enforced.
- **What I Would Have Done Differently:** 
  - Rather than hanging on a raw `sendMessage`, I should wrap the CDP script's `evaluate` blocks with explicit timeouts.
  - I should have statically verified the `EXTRACT_CONTENT` message listener existed in `content.ts` before attempting to run a live browser test.

### Run 7: Retrieve Page Content Signoff - Re-test (2026-03-07)
- **Objective:** Re-test DOM extraction (`retrieve_page_content`) after the implementer added the `EXTRACT_CONTENT` listener in `content.ts` and initialized the registry in `background.ts`.
- **What Worked:**
  - Using Playwright's native `launchPersistentContext` with the `.output/chrome-mv3` build was infinitely more reliable than attempting raw CDP `evaluate` calls against an existing `npm run dev` session.
  - Adding a small `(globalThis as any).testExtraction` hook inside `background.ts` made it trivial to test the exact tool execution path from Playwright's `background.evaluate` without hanging.
  - The extraction successfully returned the `html` and `text` from the target `example.com` tab.
- **What Didn't Work:**
  - Raw `cdp` connections to `npm run dev` using `sw.evaluate` consistently hung Playwright.
  - Calling `chrome.tabs.sendMessage` directly from a sidepanel context without `activeTab` or host permissions on that specific context triggered `Could not establish connection. Receiving end does not exist.` errors even when the content script was injected.
- **What I Would Have Done Differently:**
  - I should have defaulted to creating a small native Playwright spec (`tests/e2e/extraction.live.spec.ts`) instead of writing raw Node CDP scripts. The native harness handles extension lifecycle, background worker attachment, and context scoping perfectly out-of-the-box.

### Run 8: Footer Version Injection Debug (2026-03-08)
- **Objective:** Verify `(0.1.0)` renders in the AppFooter in both `pnpm dev` and `pnpm build:chrome` modes.
- **What Worked:**
  - `pnpm build:chrome` then `grep -o '.\{80\}getManifest.\{80\}' .output/chrome-mv3/chunks/sidepanel-*.js` was a fast, unambiguous way to confirm the production bundle contained the correct runtime call and inlined JSX children.
  - `curl -X PUT "http://127.0.0.1:9222/json/new?chrome-extension://<id>/sidepanel.html"` to open the sidepanel as a stable CDP tab — returns the `webSocketDebuggerUrl` immediately.
  - A pure Python 3 stdlib CDP WebSocket client (no `ws` npm package needed) using `socket`, `struct`, and `base64` was the most reliable way to connect to the existing dev-server Chrome instance and run `Runtime.evaluate` + `Page.captureScreenshot` without installing any new dependencies.
  - `document.querySelector("footer span")?.textContent?.trim()` returned `"(0.1.0)"` from the live dev-mode page — decisive DOM proof.
  - `Page.captureScreenshot` with no clip params captured the full sidepanel; the footer `(0.1.0)` was visually confirmed in the bottom-left corner.
- **What Didn't Work:**
  - `vite.define` with key `__APP_VERSION__` — works in plain Vite builds but WXT dev server does not inject bare globals into extension bundles in HMR mode. Crashes with `__APP_VERSION__ is not defined`.
  - `vite.define` with key `'import.meta.env.APP_VERSION'` (no `VITE_` prefix) — Vite's env var whitelist strips non-`VITE_`/`WXT_` keys from the live `import.meta.env` object in dev mode. Value is `undefined` at runtime even though TypeScript accepted it.
  - `vite.define` with key `'import.meta.env.VITE_APP_VERSION'` — works in production bundle (confirmed by grep), but NOT in WXT dev mode. Vite's `define` does static text replacement at build time only; the dev server's live `import.meta.env` object is constructed from `.env` files, not from `define` keys.
  - Headless Playwright browser (`mcp_next-devtools_browser_eval`) cannot navigate to `chrome-extension://` URLs — blocked by protocol whitelist.
  - Raw Node.js CDP WebSocket client without the `ws` package — hand-rolled frame parsing is fragile and timed out consistently.
- **What I Would Have Done Differently:**
  - Go directly to `browser.runtime.getManifest().version` as the first solution — it is the canonical WXT idiom for reading the extension version at runtime, works in ALL contexts (dev HMR, production, popup, sidepanel, content scripts) with zero config, and is already available via WXT's `browser` global.
  - Use `grep` on the built bundle immediately after every proposed fix to distinguish "build-time replacement succeeded" from "runtime access works" — those are two separate things with `vite.define`.
  - Install `ws` as a devDependency upfront if CDP automation is expected; or document the Python stdlib WS client pattern as the fallback.

## 4. Troubleshooting and Gotchas
- **Service Worker Message Hangs:** In a live test environment, if you `await chrome.tabs.sendMessage` from the background and the content script listener is missing, the promise may hang indefinitely in testing frameworks. Always wrap background API evaluations in `Promise.race([..., setTimeout])` when testing via CDP.
- **Human-Time and Network Latency:** Real-world interactions involve human delay, network latency, and machine processing time. Several to *many* seconds may pass between UI interactions or network resolutions. 
  - **Gotcha:** Automation scripts often fail because they expect immediate state changes.
  - **Solution:** You must explicitly document the 'next expected behavior' in any runbook or plan. You must also log the *actual time waited* until that behavior or action became possible. Use tools like `wait_for` with generous timeouts or explicit polling loops rather than assuming instant DOM updates.
- **Chrome Connection Refused:** `wxt dev` takes time to build and spawn the browser. If `list_pages` or MCP tools fail, Chrome isn't ready. Use a bash loop or `sleep` to wait for port 9222.
- **Manifest V3 Console Bugs:** `console.group` and `console.trace` are notorious for failing or silently swallowing nested objects in Chrome Service Workers. Always flatten telemetry to single-line string outputs (`console.info`) if you want reliable reading via `list_console_messages`.
- **Transient Extension UI Testing:** Attempting to click the extension icon to test a popup or sidepanel is unreliable via automation. Always map the Extension ID and navigate to the explicit `chrome-extension://.../path.html` URL as a primary tab to stabilize the DOM.
- **DOM Focus Eviction:** If an element loses focus unexpectedly in React, check for conditional rendering or transient `disabled={true}` states during network transitions. The browser forces a `blur` event the instant an element is disabled.
- **Outdated Agent Knowledge:** If blocked by deprecated packages or missing docs, immediately deploy external web search tools (`context7`, `web_search_exa`) rather than hallucinating paths.

- **Backend Hangs Defeat wait_for:** If you use `wait_for` expecting a UI to return to an idle state after a network request, but the backend server hangs, your script will time out. Do not rely solely on `wait_for` for network-bound UI changes; use snapshot polling to detect intermediate error states.
- **Port-Qualified Host Mocks:** Ollama cloud reroutes may normalize to `https://ollama.com` or preserve `https://ollama.com:443`. If you mock direct-cloud traffic, intercept both forms or your browser test will hang on a real network fetch that never resolves in the harness.
- **Container Restart Semantics Matter:** `make restart` only restarts the existing container process. It does not recreate the container, so it will not refresh a broken or stale bind mount. If Dockerized Ollama is supposed to reuse host `ollama signin` state, recover with `make down && make up TARGET=cpu` and then verify the mount with `docker inspect ollama`.
- **Signed-In Terminal ≠ Signed-In Container:** A terminal showing `ollama signin` success is not sufficient evidence that the container can reuse that auth state. Confirm the container actually mounted the full host `.ollama` directory, not just `.ollama/models`, before trusting any UI warning or auth result.
- **Fresh Extension Profiles Clear Stale Auth Warnings:** After fixing backend auth or rebuilding the extension bundle, old extension sessions can keep showing historical cloud-model warning labels and old chat errors. Reopen the sidepanel in a fresh extension profile or reload the extension before concluding the fix failed.
- **Auth Probe Method Matters:** In this repo, the local Ollama sign-in probe uses `POST /api/me`. Manual shell checks that use `GET /api/me` can return `405 Method Not Allowed`, which is not proof of broken authentication.
- **Playwright Extension Harness Prerequisite:** The local extension test harness requires the Playwright Chromium binary to be installed on the machine. If `chromium.launchPersistentContext()` fails with a missing executable error, run `pnpm exec playwright install chromium` before retrying the suite.
- **False Reds from Parallel Build/Test:** If a browser test depends on `.output/chrome-mv3`, do not start it in parallel with `pnpm build:chrome`. Wait for the build to complete or the suite may fail in setup with missing artifact errors instead of product failures.
- **Drawer Rename Selectors:** Generic text-input selectors can match hidden settings fields in the sidepanel shell. Prefer selectors anchored to the current conversation title value or the drawer subtree when automating rename flows.
- **`vite.define` vs `.env` in WXT Dev Mode:** `vite.define` performs static text replacement at build time only. In WXT's dev HMR server, the live `import.meta.env` object is populated exclusively from `.env` files (VITE_* / WXT_* prefixed). Any `vite.define` key mapped to `import.meta.env.*` will be `undefined` at runtime in dev mode. Use `.env` files for variables that must work in both modes, or use `browser.runtime.getManifest().version` for the extension version — it is always available in all contexts.
- **Extension Version — Canonical Pattern:** Do NOT use `vite.define` or env vars to expose the extension version. Use `browser.runtime.getManifest().version` directly. WXT injects `package.json` version into the manifest automatically; this API call works in dev, prod, popup, sidepanel, and content scripts with zero configuration.
- **CDP Without `ws` Package:** If the `ws` npm package is not installed and you need a CDP WebSocket client, use Python 3's stdlib (`socket`, `struct`, `base64`, `urllib.request`). A minimal client that handles handshake, masked send, and frame receive is ~60 lines and has no dependencies.

### Run 3: Ollama Cloud Auth Fallback And Docker State Reuse (2026-03-06)
- **Objective:** Verify the merged Ollama auth changes end-to-end in the live sidepanel: Settings draft API-key testing, disabled cloud-model states, direct-cloud fallback routing, and the canonical Docker state-mount path.
- **What Worked:**
  - Running the real extension bundle through `pnpm playwright test -c playwright.extension.config.ts` was effective once the harness mocked both local-host and direct-cloud endpoints.
  - Opening `chrome-extension://<extension-id>/sidepanel.html` as a full page kept the Settings modal, model picker, and chat DOM stable enough for repeatable evidence capture.
  - Route-level request inspection was the fastest way to prove bearer headers were withheld from `localhost` and attached only on direct Ollama Cloud requests.
  - Screenshot capture from the live spec produced durable visual evidence for disabled picker states, warning copy, and fallback notices.
- **What Didn't Work:**
  - The first direct-cloud reroute mock only intercepted `https://ollama.com/api/**`. The provider preserved `:443` in one path, which caused the browser test to hang until the mock also covered `https://ollama.com:443/api/**`.
  - Repo docs had drifted: README and one verification document still pointed to the legacy `docker/ollama/*` compose path and models-only mount, which no longer matched the canonical scripts.
- **What I Would Have Done Differently:**
  - I would have mocked both canonical and port-qualified direct-cloud hosts from the start and treated host normalization as part of the acceptance criteria.
  - I would have updated the README and verification evidence in the same patch as the Docker/auth code to avoid a second pass for repository drift.

### Run 4: Docker Auth Recovery, Stale Extension State, And Three Live Cloud Prompts (2026-03-06)
- **Objective:** Recover a real signed-in Dockerized Ollama host on `http://localhost:11435`, confirm the sidepanel stopped labeling cloud models as unavailable, and send 3 successful prompts through the live extension UI.
- **What Worked:**
  - Inspecting the live container before restarting it exposed the real failure quickly: `docker inspect ollama` showed the wrong bind mount (`C:/Users/me/.ollama/models -> /root/.ollama/models`) even though the documented root compose path expects the full host state directory at `/root/.ollama`.
  - Using the canonical Make recovery path (`make down && make up TARGET=cpu`) refreshed the mount correctly and immediately restored host sign-in reuse. After the restart, `POST http://localhost:11435/api/me` returned the signed-in user and `POST http://localhost:11435/api/chat` succeeded for `gpt-oss:120b-cloud`.
  - A fresh extension profile against the rebuilt Chrome bundle proved the UI state had recovered: the model picker listed all cloud models as selectable, and 3 live prompts (`alpha`, `bravo`, `charlie`) completed successfully. Screenshot evidence was saved to `test-results/live-sidepanel-3-prompts.png`.
  - Checking the codepath before assuming a backend failure was useful. The extension auth probe already used `POST /api/me`, so the remaining discrepancy was stale runtime state rather than a method mismatch.
- **What Didn't Work:**
  - `make restart` would not have fixed this issue because it only performs `docker restart` and does not recreate the container or refresh the bind mount. The mount bug persisted until the full `down`/`up` cycle ran.
  - Existing sidepanel sessions and old extension profiles can continue showing historical cloud-auth warnings and old option labels even after the container-side auth problem is solved.
  - Ad hoc shell portability was noisier than expected while driving one-off browser verification helpers; minimal environments did not expose the usual Windows command shims consistently.
- **What I Would Have Done Differently:**
  - I would have treated `docker inspect` as the first diagnostic step the moment a signed-in terminal and a failing UI disagreed, instead of assuming the browser state reflected the current container mount.
  - I would have explicitly reloaded the extension or opened a clean browser profile earlier to separate stale IndexedDB/UI state from real backend auth failures.
  - I would have documented in the acceptance checklist that bind-mount recovery requires `make down && make up TARGET=cpu`, not `make restart`.

## 5. Maintenance and Curation Instructions for Future Agents

### 🚨 CRITICAL AND *NOT_OPTIONAL*: PLAYWRIGHT IS FORBIDDEN 🚨
**You are REQUIRED to initiate the automation YOURSELF in live-time using your native MCP tools (`take_snapshot`, `fill`, `click`, `wait_for`, `evaluate_script`).** 
Writing and executing raw Playwright `.js` or `.cjs` scripts with hardcoded 120,000ms timeouts is STRICTLY FORBIDDEN. It wastes time, defeats the purpose of an interactive agent, and causes blind hangs. You must react to each interaction step-by-step, observing the DOM state live.

### 🚨 CRITICAL: SELF-EVOLVING AGENT PHILOSOPHY 🚨

**This document is not static documentation; it is the collective memory and accumulating intelligence of every agent that interacts with this codebase.**

**ENFORCEMENT:** All sections of this document **MUST** be filled out, updated, **AND ENHANCED** every single time an agent performs an automation run or uncovers a new finding. 

This is a living guide. By diligently capturing what works, what fails, and what can be optimized, this document will grow into a comprehensive, hyper-optimized aggregation of agent experience. Do not skip this step under any circumstances.

1. **Mandatory Updating:** Whenever you perform a browser automation run or encounter a new edge case, you must append an entry to the **Annotated Run Logs** and update the **Troubleshooting** section.
2. **Run Log Format:** Every run log entry must explicitly contain:
   - **Objective:** What was being tested.
   - **What Worked:** Which MCP tools, scripts, or strategies were highly effective.
   - **What Didn't Work:** Errors, timeouts, failed strategies, or hallucinated assumptions.
   - **What I Would Have Done Differently:** Actionable improvements for the next agent's execution strategy.
3. **Synthesis:** If a 'What Didn't Work' item reveals a universal quirk (e.g., MV3 logging limits, timing issues), abstract it and add it to the **Troubleshooting and Gotchas** section so future agents don't repeat the mistake.
4. **Disaster Recovery Precedence:** Ensure the rule to use external knowledge (`web_search_exa`, `get_code_context_exa`, `query-docs`) remains prominent. If a new API or tool breaks, document the SoTA discovery here.
5. **Skill Evolution (Paradigm Shifts):** Right now, the skill keeps the context window cheap and lean by offloading the heavy knowledge to this Markdown file. If you ever do want the skill itself to evolve (for example, adding new mandatory fields to the run logs), you or a future agent can easily update `.gemini/skills/wxt-automation-runbook/SKILL.md` directly. However, this should only be used when *necessary* to capture a true paradigm evolution or change the fundamental reflex mechanism of the skill.

### Run 8: AC-7 Context Memoization Verification (2026-03-08)
- **Objective:** Verify the two-step page context memoization invariant in `useChat.send()`. Ensure `GET_PAGE_CONTEXT_HASH` fires every time, but `GET_PAGE_CONTEXT` only fires on cache miss.
- **What Worked:** 
  - Using a single monolithic Node CDP script (`node --input-type=module`) using native WebSockets instead of `ws` package (which is absent in browser extensions).
  - Injecting a counter interceptor directly into the `chrome.runtime.onMessage.addListener` within the Service Worker via `sw.evaluate`.
  - Simulating the sidepanel `send` logic by directly invoking the `sendMessage` API from the sidepanel context via CDP, counting the resultant triggers in the SW.
- **What Didn't Work:** 
  - Using `Target.activateTarget` from an individual page CDP session fails with `Not allowed`. You must connect to the *browser-level* WebSocket debugger endpoint (`/devtools/browser/uuid`) to issue `Target` domain commands.
  - Relying on the `11435` port in settings when the Docker container was down. The sidepanel was completely broken until `11434` was manually configured, because the initial React state renders the UI disabled if `ping()` fails against the persisted `baseUrl`.
- **What I Would Have Done Differently:** 
  - Instead of struggling with React UI state and missing providers, I should have immediately bypassed the UI constraints and tested the internal `chrome.runtime.sendMessage` logic from the sidepanel context (`chrome-extension://.../sidepanel.html`) as soon as the CDP session connected. This isolates the message-passing invariant from the React rendering layer completely.

### Run 9: Agentic Browser CDP Tool Bridge Implementation (2026-04-19)
- **Objective:** Architect, implement, test, and demo the CDP Tool Bridge exposing `click_element`, `evaluate_js`, and `raw_cdp_command` to the Ollama agent via WXT's background script.
- **What Worked:**
  - Leveraging Subagent-Driven Development to dispatch specialized implementation tasks produced working tools (`click_element`, `evaluate_js`) directly mapping to CDP commands within `WebContextProvider.ts`.
  - Creating a standalone Playwright demo script (`demo-agentic-tools.mjs`) with `headless: false` successfully visualized the `EXECUTE_TOOL` message passing in real-time, showing actual DOM mutations (button click, background color change) and CDP queries.
  - Adding a `globalThis.executeTestTool` hook in the background script bypassed the need for complex content-script message routing during E2E Playwright evaluations.
- **What Didn't Work:**
  - Initially trying to execute tests in parallel with the Vite/WXT build (`pnpm run build && ...`) failed due to Windows PowerShell syntax errors (`&&` token not valid). Switching to sequential `;` commands or running them separately resolved it.
  - Assuming the `chrome.runtime.sendMessage` could be called directly inside the `backgroundWorker.evaluate` block in Playwright tests caused "Receiving end does not exist" errors.
- **What I Would Have Done Differently:**
  - For future extension E2E tests, I will rely immediately on the `globalThis` proxy pattern for background script testing to save debugging time on Chrome Extension message port lifecycles inside Playwright workers.
  - Better isolate Playwright automation scripts from native Windows shell syntax issues by favoring cross-platform npm scripts instead of chaining operators in `run_shell_command`.

### Run 10: Agentic Browser CDP Tool Bridge Expansion (2026-04-19)
- **Objective:** Expand the CDP Tool Bridge with advanced DOM interaction tools: `get_full_page_html`, `inspect_element`, and `manipulate_element`.
- **What Worked:**
  - `get_full_page_html` using `Runtime.evaluate` with `document.documentElement.outerHTML` is the most reliable way to get the entire page source without CDP `DOM.getDocument` depth/node-limit issues.
  - `inspect_element` successfully aggregates `getBoundingClientRect()`, `attributes`, and `window.getComputedStyle()` into a single semantic response, drastically reducing the number of turns needed for visual layout analysis.
  - `manipulate_element` providing a single entry point for `remove`, `set_text`, `set_style`, and `set_attribute` provides a powerful semantic interface for UI modification.
  - The `Subagent-Driven Development` workflow (via the `generalist` subagent) correctly implemented the tools in `WebContextProvider.ts` and exposed them in `toolExposure.ts` in a single coherent pass.
- **What Didn't Work:**
  - Relying on `Page.getResourceTree` or `DOM.getOuterHTML` for full source can sometimes be truncated or require multiple CDP steps if the document structure is complex. `Runtime.evaluate` remains the king of \"what the user actually sees\" extraction.
- **What I Would Have Done Differently:**
  - Add a `waitForSelector` or `waitForNetworkIdle` option to `get_full_page_html` to handle heavy SPAs that might still be hydrating when the tool is called.
