# Third-Party Notices

- **Skill package license**: MIT License (GMV Free & Open Visual Skills).
- **Runtime dependencies**: Pure Node.js ESM standard library and bundled `scripts/lib/` visual-skill-kit modules (MIT), including `scripts/lib/byok-image.mjs`, `scripts/lib/byok-video.mjs`, `scripts/lib/director-script.mjs`, and `scripts/lib/post-produce.mjs`.
- **Optional user-supplied image & video providers**: Calls Google Gemini, OpenAI, FAL, HeyGen, or a user-configured OpenAI-compatible endpoint strictly when the user supplies their own API key via local environment variables (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or `IMAGE_API_KEY` + `IMAGE_API_BASE_URL` / `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`). No credentials are stored, logged, or written to disk.
- **Showcase assets**: Built-in sample assets (`assets/character-sheet.png`, `assets/reaction-hook-5s.mp4`, `assets/full-ad-10s.mp4`, `assets/sample-preview.mp4`, and `assets/cost-receipt.json` featuring fictional DTC brand `SOLA Cellular 15% Vitamin C + Ferulic Serum`) were created specifically for GMV open-source skill evaluation and are 100% copyright-clean.
