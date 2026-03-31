# Competitive Landscape: AI Automation for Freight Brokers

**Date:** 2026-03-31

---

## Executive Summary

Yes, AI automation tools for freight brokers exist. But there is NO Gumloop/Relay-style customizable agentic workflow builder for SMB freight brokers. Every existing solution falls into one of three categories — each with a clear gap your product can exploit.

---

## The Competitive Map

### Category 1: Enterprise Platforms (Too Big, Too Expensive)

| Company | What They Do | Funding | Target | Gap |
|---------|-------------|---------|--------|-----|
| **Raft** (raft.ai) | Full lifecycle shipment automation — customs, AP matching, ETA tracking, document processing | $30M Series B (Bessemer, Eight Roads) | Top 25 global freight forwarders. 40% of A&A Top 25 are customers. | **Freight FORWARDERS, not brokers.** Enterprise pricing (custom). Way too big for a 5-person brokerage. |
| **Project44** | AI Freight Procurement Agent — carrier selection, rate benchmarking, negotiations | $800M+ total funding, $245M valuation | Enterprise shippers and mega-brokers | **Enterprise only.** Part of their $100k+/yr TMS platform. SMBs can't touch this. |
| **Transflo Workflow AI** | Back-office document processing — BOLs, PODs, invoices, fraud detection, 95%+ accuracy | Private (owned by Pegasus TransTech) | Mid-market to enterprise brokers and carriers | **Not self-serve.** Requires implementation. No agent customization. Traditional enterprise sales model. |

**Your advantage over Category 1:** They sell to the top 500 brokerages. You sell to the other 16,500. Their sales cycles are months; yours is a free trial. Their price is $50k-500k/yr; yours is $149-749/mo.

---

### Category 2: Narrow Point Solutions (Only Solve One Problem)

| Company | What They Do | Funding | Target | Gap |
|---------|-------------|---------|--------|-----|
| **Lighthouz AI** | AP/AR automation only — bill auditing, invoice generation, collections reminders | $500K (YC S24) | Freight brokers and 3PLs | **Only does billing/invoicing.** Doesn't touch quoting, carrier matching, tracking, or documents. Very early stage. |
| **Greenscreens.ai** | Dynamic pricing/rate intelligence only | $32M Series B | Mid-market brokers | **Only does pricing.** No workflow automation, no document processing, no carrier management. |
| **Parade** (now part of Truckstop) | Capacity management — matching brokers with carriers | Acquired by Truckstop | Mid to large brokers | **Only does carrier matching.** No quoting, no documents, no billing. Now buried inside Truckstop's platform. |
| **Fr8Tech** (Freight Technologies) | Digital freight marketplace with AI — quoting, booking, tracking | Public company (NASDAQ: FRGT) | Cross-border Mexico-US freight | **Niche geographic focus.** They ARE a brokerage, not selling tools TO brokerages. |

**Your advantage over Category 2:** They each solve ONE slice. A small broker needs to buy and integrate 4-5 separate tools. You offer the unified workflow with multiple agents working together.

---

### Category 3: Closest Competitors (The Ones to Watch)

| Company | What They Do | Funding | Target | Gap |
|---------|-------------|---------|--------|-----|
| **Drumkit** (drumkit.ai) | Email + TMS automation. Reads emails, auto-creates loads, auto-responds to quote requests, schedules appointments. | Unknown (early stage) | Small to mid-size brokers | **Closest competitor.** But: email-centric only (not a full workflow builder), no agent customization, no carrier matching/compliance. More "email copilot" than "AI operations team." |
| **LunaPath** (lunapath.ai) | Modular AI agents for check-calls, POD retrieval, multi-channel follow-ups, TMS updates | Unknown (early stage, lean team) | Freight brokers and 3PLs | **Strong concept** but very early. Pay-as-you-go model. No self-serve signup visible. No workflow builder — pre-built agents only. |
| **MVMNT** (mvmnt.io) | Cloud TMS with AI quoting (RateLens), real-time rate comparison, 20+ integrations | Unknown | SMB freight brokers | **This is a TMS, not a workflow automation layer.** They want to replace the broker's core system. You plug into whatever TMS they already use. |

---

## The Gap in the Market

Here's what NOBODY has built:

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│   A SELF-SERVE, CUSTOMIZABLE AI AGENT PLATFORM             │
│   BUILT SPECIFICALLY FOR SMB FREIGHT BROKERS                │
│                                                             │
│   That combines:                                            │
│   ✗ Visual workflow builder (like Relay.app)                │
│   ✗ Pre-built freight-specific agent templates              │
│   ✗ Human-in-the-loop for negotiations & exceptions         │
│   ✗ Multiple agents working together across the full        │
│     brokerage workflow (quote → book → track → invoice)     │
│   ✗ Self-serve signup with value in 10 minutes              │
│   ✗ $149-749/mo pricing (not enterprise contracts)          │
│   ✗ Plugs INTO existing TMS (not a TMS replacement)         │
│                                                             │
│   Nobody has this. This is the gap.                         │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### Why the Gap Exists

1. **Enterprise vendors go where the big money is.** Raft, Project44, and Transflo chase $100K+ contracts. Building for 5-person shops doesn't interest them.

2. **Startups build point solutions first.** Lighthouz started with invoicing. Drumkit started with email. LunaPath started with check-calls. Nobody has tried to connect the full workflow yet.

3. **Horizontal platforms don't understand freight.** Gumloop and Relay.app COULD technically automate broker workflows, but a broker would need to be a power user to set it up. No pre-built templates, no freight integrations, no industry-specific AI training.

4. **TMS vendors are slow.** McLeod, TMW, and Tai are legacy software companies. Adding AI is a feature, not their DNA. And they won't cannibalize their services revenue.

---

## Competitive Positioning Matrix

```
                    CUSTOMIZABLE
                         ▲
                         │
          Gumloop/       │        YOUR
          Relay.app      │       PRODUCT
          (horizontal,   │    (vertical,
           generic)      │    freight-specific)
                         │
   ◄─────────────────────┼─────────────────────►
   GENERIC                      FREIGHT-SPECIFIC
                         │
          Zapier/        │      Drumkit /
          Make           │      LunaPath /
          (simple,       │      Lighthouz
           generic)      │    (freight-specific
                         │     but rigid)
                         │
                         ▼
                      RIGID
```

**You want to be in the top-right quadrant:** freight-specific AND customizable.

---

## Head-to-Head: Your Product vs. Drumkit (Closest Competitor)

| Dimension | Drumkit | Your Product |
|-----------|---------|-------------|
| **Core approach** | Email copilot — reads your inbox and automates responses | Agent platform — multiple AI agents covering full workflow |
| **Workflow coverage** | Email parsing, quote responses, load building, scheduling | Quoting + carrier matching + documents + tracking + compliance + invoicing |
| **Customization** | Limited — it does what it does | High — build custom agents, modify workflows, add rules |
| **Human-in-the-loop** | Basic approval | Core feature — approval gates at every critical decision |
| **Self-serve** | Demo required | Free trial, value in 10 minutes |
| **Integration approach** | Plugs into email + TMS | Plugs into email + TMS + load boards + FMCSA + carrier databases |
| **Pricing** | ~$45K/year (enterprise-ish) | $1,800-9,000/year (SMB-friendly) |
| **Target size** | 20-200 person brokerages | 3-50 person brokerages |

---

## Threats to Monitor

| Threat | Likelihood | Impact | Mitigation |
|--------|-----------|--------|------------|
| **Drumkit moves downmarket to SMB** | Medium | High | Move faster. Win the SMB narrative before they pivot. |
| **MVMNT adds agent builder to their TMS** | Medium | Medium | Position as TMS-agnostic. "We work with any TMS." |
| **Gumloop/Relay build freight templates** | Low | Medium | Templates aren't enough — you need deep integrations (DAT, FMCSA, TMS APIs). |
| **Big TMS vendors (McLeod, TMW) add AI** | High | Medium | Their AI will be a feature, not the product. And they'll price it for enterprise. |
| **New YC startup enters same space** | Medium | High | Speed + customer relationships + community presence = defensibility. First-mover in SMB freight agents matters. |

---

## Sources

- [Drumkit AI](https://www.drumkit.ai/)
- [LunaPath AI - FreightWaves](https://www.freightwaves.com/news/lunapath-debuts-ai-platform-to-cut-broker-3pl-workloads)
- [Lighthouz AI - YC](https://www.ycombinator.com/companies/lighthouz-ai)
- [Raft AI - $30M Series B](https://www.raft.ai/resources/press-releases/raft-raises-30m-in-series-b-funding-to-transform-global-supply-chain-execution-with-ai)
- [Project44 AI Agent - FreightWaves](https://www.freightwaves.com/news/project44-launches-ai-agent-to-automate-freight-procurement-cut-costs)
- [Transflo Workflow AI](https://www.transflo.com/products/workflow-ai/for-brokers/)
- [MVMNT TMS](https://mvmnt.io/)
- [Best AI Tools for Freight Brokers 2026 - LunaPath](https://www.lunapath.ai/post/best-ai-tools-freight-brokers-2026)
- [Fr8Tech AI Results](https://fr8technologies.com/press-release/freight-technologies-reports-robust-productivity-gains-ai-native-solutions-enable-15x-domestic-and-5x-cross-border-efficiency-gains/)
- [Freight Brokerage Tech Revolution - CXTMS](https://cxtms.com/blog/freight-brokerage-technology-smart-tms-ai-competitiveness-2026)
