import http from "node:http";
import { getNebiusConfig, runSecondLookRecheck } from "./nebiusClient.ts";
import type { RecheckRequest } from "../src/types/secondLook.ts";

const port = Number(process.env.PORT ?? 8787);
const config = getNebiusConfig(process.env);

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      mode: config.apiKey ? "nebius_live" : "offline_mock",
      model: config.model,
      baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs,
    });
    return;
  }

  if (req.method === "POST" && req.url === "/api/recheck") {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as RecheckRequest;
      const result = await runSecondLookRecheck(body, config);
      sendJson(res, 200, result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid request";
      sendJson(res, 400, { error: message });
    }
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(port, () => {
  console.log(
    `Second Look API listening on http://localhost:${port} (mode: ${
      config.apiKey ? "nebius_live" : "offline_mock"
    }, model: ${config.model})`
  );
});
