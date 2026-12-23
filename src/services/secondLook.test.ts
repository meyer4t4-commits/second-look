import { describe, expect, it } from "vitest";
import { DEMO_SCENARIOS } from "../data/scenarios";
import { evaluateLocalProposal } from "../../server/detectorStub";
import {
  buildNebiusPayload,
  getNebiusConfig,
  runSecondLookRecheck,
} from "../../server/nebiusClient";

describe("Second Look pipeline", () => {
  it("raises local fall and fight proposals from synthetic pose/motion bursts", () => {
    const fallRes = evaluateLocalProposal(DEMO_SCENARIOS[0].frames);
    expect(fallRes.triggered).toBe(true);
    expect(fallRes.proposalType).toBe("POSSIBLE_FALL");

    const fightRes = evaluateLocalProposal(DEMO_SCENARIOS[3].frames);
    expect(fightRes.triggered).toBe(true);
    expect(fightRes.proposalType).toBe("POSSIBLE_FIGHT");
  });

  it("builds direct Nebius Token Factory multi-frame payload for Nemotron 3.5 Super VL", () => {
    const cfg = getNebiusConfig({ NEBIUS_API_KEY: "test-key" });
    expect(cfg.baseUrl).toBe("https://api.tokenfactory.nebius.com/v1");
    expect(cfg.model).toBe("nvidia/Nemotron-3.5-Super-VL");

    const payload = buildNebiusPayload(
      {
        scenarioId: "scn-stretch",
        proposalType: "POSSIBLE_FALL",
        cameraLabel: "CAM-02",
        triggerReason: "Low torso",
        privacyBlurApplied: true,
        blurredFaceCount: 3,
        framesBase64: ["data:image/png;base64,AAA", "data:image/png;base64,BBB"],
      },
      cfg.model
    );

    expect(payload.model).toBe("nvidia/Nemotron-3.5-Super-VL");
    expect(payload.response_format.type).toBe("json_object");
    expect(payload.messages[1].content.length).toBe(3);
  });

  it("rejects requests that have not applied privacy face blurring", async () => {
    const cfg = getNebiusConfig({});
    await expect(
      runSecondLookRecheck(
        {
          scenarioId: "scn-stretch",
          proposalType: "POSSIBLE_FALL",
          cameraLabel: "CAM-02",
          triggerReason: "Low torso",
          privacyBlurApplied: false,
          blurredFaceCount: 0,
          framesBase64: ["data:image/png;base64,AAA"],
        },
        cfg
      )
    ).rejects.toThrow(/Privacy guard/);
  });

  it("fails open when Nebius Token Factory times out or errors", async () => {
    const cfg = getNebiusConfig({ NEBIUS_API_KEY: "test-key", NEBIUS_TIMEOUT_MS: "1500" });
    const failingFetch = async () => {
      throw new Error("Connection timed out");
    };

    const res = await runSecondLookRecheck(
      {
        scenarioId: "scn-slip",
        proposalType: "POSSIBLE_FALL",
        cameraLabel: "CAM-05",
        triggerReason: "Abrupt drop",
        privacyBlurApplied: true,
        blurredFaceCount: 3,
        framesBase64: ["data:image/png;base64,AAA"],
      },
      cfg,
      failingFetch as unknown as typeof fetch
    );

    expect(res.status).toBe("fail_open");
    expect(res.verdict).toBe("unchecked");
    expect(res.needsHuman).toBe(true);
    expect(res.reason).toContain("FAIL-OPEN ACTIVE");
  });

  it("runs cleanly in $0 offline mock mode when NEBIUS_API_KEY is unset", async () => {
    const cfg = getNebiusConfig({});
    const res = await runSecondLookRecheck(
      {
        scenarioId: "scn-stretch",
        proposalType: "POSSIBLE_FALL",
        cameraLabel: "CAM-02",
        triggerReason: "Low torso",
        privacyBlurApplied: true,
        blurredFaceCount: 3,
        framesBase64: ["data:image/png;base64,AAA"],
      },
      cfg
    );

    expect(res.status).toBe("ok");
    expect(res.mode).toBe("offline_mock");
    expect(res.verdict).toBe("look_alike");
    expect(res.estimatedCostUsd).toBe(0);
    expect(res.privacyVerified).toBe(true);
  });
});
