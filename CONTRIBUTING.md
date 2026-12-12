# Contributing to `gmvdotdev/skills`

Thank you for your interest in **GMV Open Agent Skills** (`v1.4.1`, 33 MIT-licensed, read-only e-commerce Agent Skills).

---

## First-Party Security Boundary

`gmvdotdev/skills` is maintained as a **signed, audited first-party plugin bundle** (`plugin.json` + automated deterministic validation in [`validate-skills.mjs`](validate-skills.mjs)). Every skill in this repository is audited to guarantee:

- Strictly read-only execution against live merchant store data (zero store mutation calls);
- Deterministic evaluation fixtures with de-identified sample data (zero real customer PII);
- Strictly allowlisted environment variables and API endpoints for optional BYOK creative skills;
- Zero unverified third-party runtime dependencies or fabricated `npx` install commands.

Because users install this repository directly as a trusted plugin bundle (`npx skills add gmvdotdev/skills`), **we do not merge third-party standalone skills or external MCP servers directly into `gmvdotdev/skills`**.

### Want to List Your Third-Party Agent Skill or MCP Server?

Submit it for **$0** (no reciprocal badge, no affiliate links, no pay-to-play) via either channel:

1. **GitHub PR / Issue:** [`gmvdotdev/awesome-ecommerce-ai`](https://github.com/gmvdotdev/awesome-ecommerce-ai) — our community-curated directory of E-Commerce AI tools, MCP servers, and Agent Skills (`SKILL.md`).
2. **Web Form:** [`https://gmv.dev/submit`](https://gmv.dev/submit) — reviewed for inclusion in [gmv.dev](https://gmv.dev) and [`mcp.gmv.dev`](https://gmv.dev/mcp).

---

## Pull Requests Accepted in `gmvdotdev/skills`

We welcome focused pull requests that strengthen the existing first-party skill suite:

- **Bug fixes** in existing skill scripts, calculations, or output renderers;
- **Evaluation & test improvements** (stronger assertions, edge-case synthetic fixtures, host compatibility fixes);
- **Documentation improvements** (`SKILL.md`, `references/hosts.md`, `references/sidekick-prompt.md`, `README.md`);
- **Schema alignment** with [`UNIFIED-SCHEMA.md`](UNIFIED-SCHEMA.md) (`https://gmv.dev/schema`);
- **Accessibility, contrast, or layout fixes** for generated HTML/PNG/WebP preview artifacts.

### Before Opening a PR

1. Keep changes strictly read-only on merchant store data and free of real customer PII or embedded credentials.
2. Preserve compatibility with [`plugin.json`](plugin.json) and existing `eval/eval.json` contracts.
3. Run the validator locally (Node.js >= 20) and verify all 33 skills pass:

```bash
node validate-skills.mjs
```

4. Keep PRs concise, single-purpose, and free of affiliate/tracking URLs or unverified third-party install commands.

---

## Reporting Security Vulnerabilities

Please do **not** open public GitHub issues or pull requests for undisclosed security vulnerabilities.

Follow our private disclosure policy in [**`SECURITY.md`**](SECURITY.md) (GitHub Security Advisories or `security@gmv.dev`).
