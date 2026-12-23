import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Eye,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  WifiOff,
  XCircle,
} from "lucide-react";
import { DEMO_SCENARIOS } from "./data/scenarios";
import { renderScenarioBurst } from "./services/frameRenderer";
import { requestSecondLook } from "./services/recheckApi";
import type {
  AuditLogEntry,
  HumanDecision,
  RecheckResponse,
  VerdictType,
} from "./types/secondLook";

const VERDICT_META: Record<
  VerdictType,
  { label: string; pillClass: string }
> = {
  confirm: { label: "CONFIRM SAFETY ALERT", pillClass: "pill-rose" },
  look_alike: { label: "LOOK-ALIKE (SUPPRESSIBLE)", pillClass: "pill-emerald" },
  unclear: { label: "UNCLEAR · NEEDS HUMAN", pillClass: "pill-amber" },
  unchecked: { label: "FAIL-OPEN · UNCHECKED", pillClass: "pill-amber" },
};

const DECISION_LABEL: Record<HumanDecision, string> = {
  PENDING: "Pending human review",
  CONFIRMED_ALERT: "Human Confirmed Alert",
  DISMISSED_LOOKALIKE: "Human Dismissed",
  ESCALATED_UNCHECKED: "Escalated (Fail-Open)",
};

export function App() {
  const [selectedId, setSelectedId] = useState<string>(DEMO_SCENARIOS[0].id);
  const [showPrivacyOverlay, setShowPrivacyOverlay] = useState<boolean>(true);
  const [simulateTimeout, setSimulateTimeout] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [verdictsByScenario, setVerdictsByScenario] = useState<Record<string, RecheckResponse>>({});
  const [decisionsByScenario, setDecisionsByScenario] = useState<Record<string, HumanDecision>>({});
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);

  const selectedScenario = useMemo(
    () => DEMO_SCENARIOS.find((s) => s.id === selectedId) ?? DEMO_SCENARIOS[0],
    [selectedId]
  );

  const renderedFrames = useMemo(
    () => renderScenarioBurst(selectedScenario, true, showPrivacyOverlay),
    [selectedScenario, showPrivacyOverlay]
  );

  const totalBlurredFaces = useMemo(
    () => renderedFrames.reduce((sum, f) => sum + f.blurredFaceCount, 0),
    [renderedFrames]
  );

  const activeVerdict = verdictsByScenario[selectedScenario.id];
  const activeDecision = decisionsByScenario[selectedScenario.id] ?? "PENDING";

  async function runRecheck(scenarioId = selectedScenario.id, forceTimeout = simulateTimeout) {
    const scenario = DEMO_SCENARIOS.find((s) => s.id === scenarioId) ?? selectedScenario;
    const frames = renderScenarioBurst(scenario, true, false);
    const faceCount = frames.reduce((s, f) => s + f.blurredFaceCount, 0);

    setLoading(true);
    try {
      const response = await requestSecondLook({
        scenarioId: scenario.id,
        proposalType: scenario.proposalType,
        cameraLabel: scenario.cameraLabel,
        triggerReason: scenario.triggerReason,
        privacyBlurApplied: true,
        blurredFaceCount: faceCount,
        framesBase64: frames.map((f) => f.dataUrl),
        simulateTimeout: forceTimeout,
      });

      setVerdictsByScenario((prev) => ({ ...prev, [scenario.id]: response }));
      setAuditLog((prev) => [
        {
          id: `log-${Date.now()}-${scenario.id}`,
          scenarioId: scenario.id,
          scenarioTitle: scenario.title,
          proposalType: scenario.proposalType,
          mode: response.mode,
          model: response.model,
          verdict: response.verdict,
          latencyMs: response.latencyMs,
          totalTokens: response.promptTokens + response.completionTokens,
          humanDecision: decisionsByScenario[scenario.id] ?? "PENDING",
          timestampLabel: new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
          }),
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Run initial $0 mock check on first scenario so judges immediately see a complete verdict card
    if (!verdictsByScenario[DEMO_SCENARIOS[0].id]) {
      void runRecheck(DEMO_SCENARIOS[0].id, false);
    }
  }, []);

  function recordHumanDecision(decision: HumanDecision) {
    setDecisionsByScenario((prev) => ({ ...prev, [selectedScenario.id]: decision }));
    setAuditLog((prev) =>
      prev.map((entry, idx) =>
        idx === 0 && entry.scenarioId === selectedScenario.id
          ? { ...entry, humanDecision: decision }
          : entry
      )
    );
  }

  return (
    <div className="shell">
      <div className="top-strip">
        <div className="strip-left">
          <span className="pill pill-cyan">Nebius Token Factory</span>
          <span>
            Direct endpoint: <code className="mono">api.tokenfactory.nebius.com/v1</code> · Model:{" "}
            <strong style={{ color: "#e2e8f0" }}>NVIDIA Nemotron 3.5 Super VL</strong>
          </span>
        </div>
        <div className="strip-left">
          <span className="pill pill-emerald">Privacy Blur Enforced</span>
          <span className="mono" style={{ fontSize: 11 }}>
            Fall & Fight Look-Alikes · Synthetic Demo ($0 Offline Mock Mode Ready)
          </span>
        </div>
      </div>

      <header className="header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-icon">
              <Eye size={20} />
            </div>
            <div>
              <h1>Second Look</h1>
              <div className="brand-sub">
                Edge camera raises a proposal → Nemotron 3.5 Super VL re-checks privacy-blurred frames → Human decides
              </div>
            </div>
          </div>

          <div className="controls-bar">
            <button
              type="button"
              className={`toggle-chip ${showPrivacyOverlay ? "active-emerald" : ""}`}
              onClick={() => setShowPrivacyOverlay((v) => !v)}
            >
              <ShieldCheck size={14} />
              Privacy Overlay: {showPrivacyOverlay ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              className={`toggle-chip ${simulateTimeout ? "active-amber" : ""}`}
              onClick={() => {
                const next = !simulateTimeout;
                setSimulateTimeout(next);
                void runRecheck(selectedScenario.id, next);
              }}
            >
              <WifiOff size={14} />
              Simulate Timeout (Fail-Open): {simulateTimeout ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <div className="workspace">
          <section className="panel" aria-label="Local detector proposal queue">
            <div className="panel-head">
              <h2 className="panel-title">
                <Cpu size={15} />
                Local Proposal Queue ({DEMO_SCENARIOS.length})
              </h2>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                Stage 1 Trigger
              </span>
            </div>

            <div>
              {DEMO_SCENARIOS.map((scn) => {
                const v = verdictsByScenario[scn.id];
                const d = decisionsByScenario[scn.id] ?? "PENDING";
                return (
                  <button
                    key={scn.id}
                    type="button"
                    className={`queue-item ${scn.id === selectedScenario.id ? "selected" : ""}`}
                    onClick={() => setSelectedId(scn.id)}
                  >
                    <div className="q-top">
                      <span className="q-title">{scn.title}</span>
                      <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {Math.round(scn.detectorConfidence * 100)}%
                      </span>
                    </div>
                    <div className="q-meta">
                      <span
                        className={`pill ${
                          scn.proposalType === "POSSIBLE_FALL" ? "pill-amber" : "pill-rose"
                        }`}
                      >
                        {scn.proposalType.replace("_", " ")}
                      </span>
                      {v && (
                        <span className={`pill ${VERDICT_META[v.verdict].pillClass}`}>
                          {v.verdict.replace("_", " ")}
                        </span>
                      )}
                      {d !== "PENDING" && (
                        <span className="pill pill-cyan">{DECISION_LABEL[d]}</span>
                      )}
                    </div>
                    <div className="q-sub">
                      {scn.cameraLabel} · {scn.locationLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel" aria-label="Second Look inspection panel">
            <div className="panel-head">
              <h2 className="panel-title">
                <Sparkles size={15} />
                Stage 2 Vision-Language Re-Check
              </h2>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void runRecheck(selectedScenario.id, simulateTimeout)}
                disabled={loading}
              >
                <Sparkles size={14} />
                {loading ? "Checking Scene..." : "Run Second Look"}
              </button>
            </div>

            <div className="detail-body">
              <div className="detail-top">
                <div>
                  <h2>{selectedScenario.title}</h2>
                  <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                    {selectedScenario.cameraLabel} · {selectedScenario.locationLabel}
                  </div>
                  <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 6 }}>
                    <strong>Local proposal trigger:</strong> {selectedScenario.triggerReason}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="pill pill-emerald">
                    {totalBlurredFaces} face regions blurred locally
                  </span>
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-muted)",
                    marginBottom: 8,
                  }}
                >
                  Privacy-Blurred 3-Frame Burst Sent to Nemotron 3.5 Super VL (2 s spacing)
                </div>
                <div className="burst-grid">
                  {renderedFrames.map((frame) => (
                    <div key={frame.offsetLabel} className="frame-card">
                      <img src={frame.dataUrl} alt={frame.sceneCaption} />
                      <div className="frame-caption">
                        <strong style={{ color: "#e2e8f0" }}>{frame.offsetLabel}:</strong>{" "}
                        {frame.sceneCaption}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {activeVerdict ? (
                <div className={`verdict-card ${activeVerdict.verdict}`}>
                  <div className="verdict-head">
                    <div className="verdict-title">
                      {activeVerdict.verdict === "confirm" ? (
                        <ShieldAlert size={18} color="#fb7185" />
                      ) : activeVerdict.verdict === "look_alike" ? (
                        <CheckCircle2 size={18} color="#34d399" />
                      ) : (
                        <AlertTriangle size={18} color="#fbbf24" />
                      )}
                      <span>{VERDICT_META[activeVerdict.verdict].label}</span>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className={`pill ${VERDICT_META[activeVerdict.verdict].pillClass}`}>
                        {activeVerdict.mode === "nebius_live"
                          ? "Nebius Live"
                          : activeVerdict.mode === "fail_open"
                          ? "Fail-Open Fallback"
                          : "Offline Mock ($0)"}
                      </span>
                      {activeVerdict.confidence > 0 && (
                        <span className="mono" style={{ fontSize: 12 }}>
                          Confidence: {Math.round(activeVerdict.confidence * 100)}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                    {activeVerdict.sceneSummary}
                  </div>
                  <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 8 }}>
                    {activeVerdict.reason}
                  </div>
                  <div style={{ fontSize: 13, color: "#e2e8f0" }}>
                    <strong>Recommended next step:</strong> {activeVerdict.recommendedAction}
                  </div>

                  <div className="metric-strip mono">
                    <span className="metric-chip">Model: {activeVerdict.model}</span>
                    <span className="metric-chip">
                      <Clock size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                      Latency: {activeVerdict.latencyMs} ms
                    </span>
                    <span className="metric-chip">
                      Tokens: {activeVerdict.promptTokens} in / {activeVerdict.completionTokens} out
                    </span>
                    <span className="metric-chip">
                      Est. Cost: ${activeVerdict.estimatedCostUsd.toFixed(4)}
                    </span>
                    <span className="metric-chip">
                      Privacy: {activeVerdict.blurredFaceCount} faces blurred
                    </span>
                  </div>
                </div>
              ) : (
                <div className="verdict-card">
                  Click <strong>Run Second Look</strong> to send this privacy-blurred 3-frame burst
                  for scene re-check.
                </div>
              )}

              <div className="human-bar">
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <UserCheck size={16} color="#38bdf8" />
                  <span>
                    <strong>Human-in-the-Loop Decision:</strong>{" "}
                    <span className="mono" style={{ color: "var(--cyan)" }}>
                      {DECISION_LABEL[activeDecision]}
                    </span>
                  </span>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-confirm"
                    onClick={() => recordHumanDecision("CONFIRMED_ALERT")}
                  >
                    <ShieldAlert size={14} />
                    Confirm & Escalate
                  </button>
                  <button
                    type="button"
                    className="btn btn-dismiss"
                    onClick={() => recordHumanDecision("DISMISSED_LOOKALIKE")}
                  >
                    <XCircle size={14} />
                    Dismiss Look-Alike
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => recordHumanDecision("ESCALATED_UNCHECKED")}
                  >
                    Keep Flagged
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="panel" aria-label="Decision and token audit log">
          <div className="panel-head">
            <h2 className="panel-title">Re-Check Audit Log (Tokens, Latency & Human Decisions)</h2>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Nothing is auto-dispatched without human sign-off
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Scenario</th>
                  <th>Proposal</th>
                  <th>Mode</th>
                  <th>Model Verdict</th>
                  <th>Latency</th>
                  <th>Tokens</th>
                  <th>Human Decision</th>
                </tr>
              </thead>
              <tbody>
                {auditLog.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ color: "var(--text-muted)" }}>
                      Run a Second Look re-check to populate the audit log.
                    </td>
                  </tr>
                ) : (
                  auditLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="mono" style={{ fontSize: 12 }}>{entry.timestampLabel}</td>
                      <td>{entry.scenarioTitle}</td>
                      <td className="mono" style={{ fontSize: 12 }}>{entry.proposalType}</td>
                      <td className="mono" style={{ fontSize: 12 }}>{entry.mode}</td>
                      <td>
                        <span className={`pill ${VERDICT_META[entry.verdict].pillClass}`}>
                          {entry.verdict.replace("_", " ")}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>{entry.latencyMs} ms</td>
                      <td className="mono" style={{ fontSize: 12 }}>{entry.totalTokens}</td>
                      <td>{DECISION_LABEL[entry.humanDecision]}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
