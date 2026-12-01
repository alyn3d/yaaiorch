// SPDX-FileCopyrightText: 2026 alyn3d and contributors
// SPDX-License-Identifier: GPL-3.0-only

// Fake Ollama for tests: the parts of its HTTP API orch uses (/api/version, /api/tags, /api/show, /api/ps,
// /api/create, /api/generate, and the Anthropic-compatible /v1/messages for the tool probe). No model runs.
//
// In-process: `const o = await startFakeOllama(opts)` -> { url, requests, close() }.
// As its own process (the scenario tests block their event loop with spawnSync): `node fake-ollama.mjs` with the
// options as JSON in FAKE_OLLAMA (same shape); it prints "PORT <n>" once listening.
//
// opts: version ("0.40.19"); models: { "<name>": { ctx?: num_ctx parameter, trained?: context_length,
//   layers?: block_count, tools?: true (tool_use) | false (the call as plain text), size?, vram?: loaded size_vram } };
//   oomAbove: /api/generate fails with a CUDA out-of-memory error unless the created model's num_gpu <= this.

import { createServer } from "node:http";

export function startFakeOllama(opts = {}) {
  const version = opts.version ?? "0.40.19";
  const models = structuredClone(opts.models ?? {});
  const requests = [];
  const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : undefined;
      const path = req.url.split("?")[0];
      requests.push({ method: req.method, path, body });
      const m = body?.model !== undefined ? models[body.model] : undefined;
      const missing = () => json(res, 404, { error: `model '${body?.model}' not found` });
      if (path === "/api/version") return json(res, 200, { version });
      if (path === "/api/tags")
        return json(res, 200, {
          models: Object.entries(models).map(([name, x]) => ({
            name,
            model: name,
            size: x.size ?? 1000,
            digest: x.digest ?? `d-${name}`,
            details: { parameter_size: "8B", quantization_level: "Q4_K_M" },
          })),
        });
      if (path === "/api/ps")
        return json(res, 200, {
          models: Object.entries(models)
            .filter(([, x]) => x.vram !== undefined)
            .map(([name, x]) => ({ name, size: x.size ?? 1000, size_vram: x.vram })),
        });
      if (path === "/api/show") {
        if (!m) return missing();
        return json(res, 200, {
          parameters: [m.ctx ? `num_ctx                        ${m.ctx}` : "", m.numGpu !== undefined ? `num_gpu ${m.numGpu}` : ""].filter(Boolean).join("\n"),
          model_info: { "general.architecture": "fake", "fake.context_length": m.trained ?? 262144, "fake.block_count": m.layers ?? 48 },
          capabilities: ["completion", "tools"],
        });
      }
      if (path === "/api/create") {
        const from = models[body.from];
        if (!from) return json(res, 404, { error: `model '${body.from}' not found` });
        models[body.model] = { ...from, ctx: body.parameters?.num_ctx, numGpu: body.parameters?.num_gpu, digest: undefined };
        return json(res, 200, { status: "success" });
      }
      if (path === "/api/generate") {
        if (!m) return missing();
        if (opts.oomAbove !== undefined && !(m.numGpu !== undefined && m.numGpu <= opts.oomAbove))
          return json(res, 500, { error: "llama-server reported out-of-memory during startup: cudaMalloc failed: out of memory" });
        return json(res, 200, { model: body.model, response: "", done: true });
      }
      if (path === "/v1/messages") {
        if (!m) return json(res, 404, { type: "error", error: { type: "not_found_error", message: `model '${body.model}' not found` } });
        const content = m.tools
          ? [{ type: "tool_use", id: "call_1", name: body.tools?.[0]?.name ?? "x", input: { city: "Paris" } }]
          : [{ type: "text", text: '{"name": "get_weather", "arguments": {"city": "Paris"}}' }];
        return json(res, 200, { id: "msg_1", type: "message", role: "assistant", model: body.model, content, stop_reason: m.tools ? "tool_use" : "end_turn" });
      }
      json(res, 404, { error: "not found" });
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, port, requests, models, close: () => new Promise((r) => server.close(r)) });
    }),
  );
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const o = await startFakeOllama(JSON.parse(process.env.FAKE_OLLAMA || "{}"));
  console.log(`PORT ${o.port}`);
}
