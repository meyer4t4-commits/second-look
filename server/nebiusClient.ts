import type { RecheckRequest, RecheckResponse, VerdictType } from "../src/types/secondLook.ts";

export interface NebiusConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

export function getNebiusConfig(env: Record<string, string | undefined> = {}): NebiusConfig {
  return {
    apiKey: (env.NEBIUS_API_KEY ?? "").trim(),
    baseUrl: (env.NEBIUS_BASE_URL ?? "https://api.tokenfactory.nebius.com/v1").replace(/\/$/, ""),
    model: (env.NEBIUS_MODEL ?? "nvidia/Nemotron-3.5-Super-VL").trim(),
    timeoutMs: Number(env.NEBIUS_TIMEOUT_MS ?? 8000) || 8000,
  };
}

export function buildNebiusPayload(req: RecheckRequest, model: string) {
  const systemPrompt = [
    "You are Second Look, a safety-alert scene re-check assistant.",
    "You receive a short multi-frame burst (2 seconds apart) with faces already blurred for privacy.",
    "Your job is to judge whether the local camera proposal is a real safety event or a benign look-alike.",
    "Return strict JSON with keys: verdict (confirm | look_alike | unclear), confidence (0..1), sceneSummary, reason, recommendedAction.",
    "If the footage is ambiguous, occluded, or too dark, return verdict: unclear so a human reviews it.",
  ].join(" ");

  const contentParts: Array<
    { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }
  > = [
    {
      type: "text",
      text: `Local proposal: ${req.proposalType} on ${req.cameraLabel}. Local trigger note: ${req.triggerReason}. Inspect all ${req.framesBase64.length} privacy-blurred frames and return strict JSON.`,
    },
    ...req.framesBase64.map((dataUrl) => ({
      type: "image_url" as const,
      image_url: { url: dataUrl },
    })),
  ];

  return {
    model,
    temperature: 0.1,
    max_tokens: 300,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: contentParts },
    ],
  };
}

export function buildFailOpenResponse(
  req: RecheckRequest,
  config: NebiusConfig,
  latencyMs: number,
  errorReason: string
): RecheckResponse {
  return {
    status: "fail_open",
    mode: "fail_open",
    model: config.model,
    endpoint: `${config.baseUrl}/chat/completions`,
    verdict: "unchecked",
    confidence: 0,
    sceneSummary: "Second-stage vision-language check did not complete in time.",
    reason: `FAIL-OPEN ACTIVE: ${errorReason}. The original local proposal (${req.proposalType}) is preserved unchanged for immediate human review.`,
    recommendedAction: "Review frames manually now. Cloud re-check never suppresses an unchecked alert.",
    needsHuman: true,
    latencyMs,
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    privacyVerified: req.privacyBlurApplied,
    blurredFaceCount: req.blurredFaceCount,
    timestampIso: new Date().toISOString(),
  };
}

const MOCK_VERDICTS: Record<
  string,
  {
    verdict: Exclude<VerdictType, "unchecked">;
    confidence: number;
    sceneSummary: string;
    reason: string;
    recommendedAction: string;
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
  }
> = {
  "scn-stretch": {
    verdict: "look_alike",
    confidence: 0.93,
    sceneSummary: "One person intentionally seated and stretching on a floor mat across all three frames.",
    reason: "Controlled downward transition onto a visible floor mat, steady limb posture, and deliberate stretching movement rather than an uncontrolled fall.",
    recommendedAction: "Safe to dismiss as a benign look-alike after quick human glance.",
    latencyMs: 640,
    promptTokens: 1180,
    completionTokens: 96,
  },
  "scn-slip": {
    verdict: "confirm",
    confidence: 0.91,
    sceneSummary: "Person loses footing near wet-floor corridor sign and remains immobile on the floor at t+2s and t+4s.",
    reason: "Abrupt posture drop from upright to supine with no recovery movement across 4 seconds of follow-up frames.",
    recommendedAction: "Confirm alert and dispatch on-site staff check immediately.",
    latencyMs: 710,
    promptTokens: 1210,
    completionTokens: 104,
  },
  "scn-hug": {
    verdict: "look_alike",
    confidence: 0.89,
    sceneSummary: "Two people walk briskly toward each other in the main lobby, embrace briefly, and step apart calmly.",
    reason: "Initial rapid closing speed triggered the proximity heuristic, but t+2s and t+4s show relaxed posture, no strikes, and friendly separation.",
    recommendedAction: "Safe to dismiss as a look-alike after human review.",
    latencyMs: 615,
    promptTokens: 1195,
    completionTokens: 92,
  },
  "scn-shove": {
    verdict: "confirm",
    confidence: 0.88,
    sceneSummary: "Two individuals engage in repeated shoving in the courtyard with aggressive stances across all three frames.",
    reason: "Sustained forceful contact, defensive arm posture, and repeated lunging motions persist across t=0s, t+2s, and t+4s.",
    recommendedAction: "Confirm alert and notify on-site safety personnel.",
    latencyMs: 735,
    promptTokens: 1230,
    completionTokens: 108,
  },
  "scn-shadow": {
    verdict: "unclear",
    confidence: 0.44,
    sceneSummary: "Low-light stairwell landing with partial railing occlusion; subject posture cannot be verified reliably.",
    reason: "Heavy shadow and stairwell handrail block clear visibility of the person's torso and movement across the burst.",
    recommendedAction: "Keep flagged for human operator review or check adjacent camera.",
    latencyMs: 690,
    promptTokens: 1160,
    completionTokens: 89,
  },
};

export async function runSecondLookRecheck(
  req: RecheckRequest,
  config: NebiusConfig,
  fetchImpl: typeof fetch = fetch
): Promise<RecheckResponse> {
  const started = Date.now();

  if (!req.privacyBlurApplied) {
    throw new Error("Privacy guard: frames must have client-side face blur applied before re-check.");
  }

  if (req.simulateTimeout) {
    return buildFailOpenResponse(
      req,
      config,
      config.timeoutMs,
      `Simulated timeout after ${config.timeoutMs} ms`
    );
  }

  // Clean $0 Offline Mock Mode when NEBIUS_API_KEY is not configured or forceMock is requested
  if (!config.apiKey || req.forceMock) {
    const preset = MOCK_VERDICTS[req.scenarioId] ?? MOCK_VERDICTS["scn-shadow"];
    return {
      status: "ok",
      mode: "offline_mock",
      model: config.model,
      endpoint: `${config.baseUrl}/chat/completions`,
      verdict: preset.verdict,
      confidence: preset.confidence,
      sceneSummary: preset.sceneSummary,
      reason: preset.reason,
      recommendedAction: preset.recommendedAction,
      needsHuman: true,
      latencyMs: preset.latencyMs,
      promptTokens: preset.promptTokens,
      completionTokens: preset.completionTokens,
      estimatedCostUsd: 0,
      privacyVerified: true,
      blurredFaceCount: req.blurredFaceCount,
      timestampIso: new Date().toISOString(),
    };
  }

  const endpoint = `${config.baseUrl}/chat/completions`;
  const payload = buildNebiusPayload(req, config.model);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const latencyMs = Date.now() - started;

    if (!response.ok) {
      return buildFailOpenResponse(
        req,
        config,
        latencyMs,
        `Nebius Token Factory returned HTTP ${response.status}`
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const rawText = data.choices?.[0]?.message?.content ?? "";
    const parsed = JSON.parse(rawText) as {
      verdict?: VerdictType;
      confidence?: number;
      sceneSummary?: string;
      reason?: string;
      recommendedAction?: string;
    };

    const verdict: VerdictType =
      parsed.verdict === "confirm" ||
      parsed.verdict === "look_alike" ||
      parsed.verdict === "unclear"
        ? parsed.verdict
        : "unclear";

    const promptTokens = data.usage?.prompt_tokens ?? 0;
    const completionTokens = data.usage?.completion_tokens ?? 0;

    return {
      status: "ok",
      mode: "nebius_live",
      model: config.model,
      endpoint,
      verdict,
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.5,
      sceneSummary: parsed.sceneSummary ?? "Model analyzed burst frames.",
      reason: parsed.reason ?? "See structured model output.",
      recommendedAction: parsed.recommendedAction ?? "Human operator makes final decision.",
      needsHuman: true,
      latencyMs,
      promptTokens,
      completionTokens,
      estimatedCostUsd: Number((((promptTokens + completionTokens) / 1_000_000) * 0.4).toFixed(5)),
      privacyVerified: true,
      blurredFaceCount: req.blurredFaceCount,
      timestampIso: new Date().toISOString(),
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : "Unknown network error";
    return buildFailOpenResponse(req, config, latencyMs, message);
  } finally {
    clearTimeout(timer);
  }
}
