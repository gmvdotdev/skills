# Third-Party Notices

This skill is licensed under the **MIT License** by `gmv.dev`.

## Runtime & Asset Notices

- **Shared visual kernel (`scripts/lib/`)**: Bundled from `@gmv/visual-skill-kit` (MIT License), zero external npm dependencies.
- **Typography**: Uses local operating-system UI font stacks (`SF Pro Display`, `SF Pro Text`, `Inter`, `Helvetica Neue`, `system-ui`). No third-party webfonts are downloaded or bundled.
- **Icons**: Inline SVG checkmarks and crosses authored directly in `references/template.html` under the MIT License.
- **Rendering**: Uses the user's locally installed Playwright Chromium runtime and optional local `cwebp` / `ffmpeg` binaries when exporting PNG/WebP stills.
