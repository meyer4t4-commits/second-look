# Second Look

**A camera flags something. A vision-language model checks the scene before anyone gets alerted.**

Built for the **Nebius AI Builder Hackathon** (targeting Overall Prizes + **Best Use of NVIDIA** with **NVIDIA Nemotron 3.5 Super VL** on **Nebius Token Factory**).

## The Problem

Safety cameras in senior living hallways, recreation centers, schools, and transit plazas can flag possible falls or physical altercations, but simple motion/pose detectors frequently fire on benign look-alikes: someone lying on a mat to stretch, two friends hugging in a lobby, or heavy stairwell shadows. Too many false alarms cause staff to tune out alerts.

## How Second Look Works

```
Stage 1 (Local Edge Stub)
  Lightweight pose/motion rule raises a candidate PROPOSAL (Possible Fall / Possible Fight)
         |
         v  (Only proposals leave the device; idle footage never calls the cloud)
Privacy-First Pre-Flight (Browser Canvas)
  Extracts 3-frame burst (t=0s, t+2s, t+4s) + pixel-blurs all detected faces locally
         |
         v  (Direct OpenAI-compatible API call)
Stage 2 (Nebius Token Factory -> NVIDIA Nemotron 3.5 Super VL)
  Returns strict JSON: verdict (confirm | look_alike | unclear), sceneSummary, reason, confidence
  Timeout / Error -> FAIL OPEN (marks 'unchecked' and preserves proposal for immediate human review)
         |
         v
Stage 3 (Human-in-the-Loop Review Queue)
  Operator inspects frames + explanation, confirms or dismisses, with full token & latency audit log
```

## Key Design Principles

- **Direct Nebius Token Factory Integration:** Calls `https://api.tokenfactory.nebius.com/v1/chat/completions` directly with `nvidia/Nemotron-3.5-Super-VL` (`server/nebiusClient.ts`).
- **Privacy by Default:** Client-side face blurring runs before frames are packaged; the backend rejects any request missing `privacyBlurApplied: true`.
- **Fail-Open Safety Guarantee:** If the cloud endpoint times out or returns an error, the system fails open (`verdict: "unchecked"`, `needsHuman: true`) so a network issue never silences an alert. Testable with one click via the **Simulate Timeout (Fail-Open)** toggle.
- **Clean $0 Offline Mock Mode:** Runs out of the box with `NEBIUS_API_KEY` unset so anyone can test the full UI, privacy blur, fail-open behavior, and audit log at $0 spend before connecting free Nebius Builder Program credits.

## Quick Start (Local, $0 Offline Mock Mode)

```bash
npm install
npm test
npm run build
```

Run the local API server and Vite frontend:

```bash
# Terminal 1: API server (runs in $0 Offline Mock Mode if NEBIUS_API_KEY is unset)
npm run server

# Terminal 2: Frontend UI
npm run dev
```

## Connecting Live Nebius Token Factory Credits

1. Apply for the free **Nebius Builder Program** at https://dev.nebius.com/builders ($25 Token Factory credits, no credit card required).
2. Copy `.env.example` to `.env` and set `NEBIUS_API_KEY` (never commit `.env` to git).
3. Restart `npm run server` — `/api/health` will report `mode: "nebius_live"` and every **Run Second Look** click will call `nvidia/Nemotron-3.5-Super-VL` on Nebius Token Factory directly.

## Scope & Synthetic Data Notice

All demo clips in this public open-source repository are 100% synthetic canvas-rendered scenes focused strictly on fall and fight/crowding look-alikes. No real individuals, private surveillance footage, or proprietary detector weights are included.

## License

MIT License — see [LICENSE](./LICENSE).
