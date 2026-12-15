// Local Playwright still-frame (2x DPR PNG/WebP + layout-guard) and deterministic video exporter
// (GSAP timeline frame stepping + H.264 yuv420p +faststart MP4 via ffmpeg, with Playwright WebM fallback).
// Pure Node ESM with zero required npm dependencies; supports Node Playwright or local Python Playwright bridge.

import { spawnSync } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  LAYOUT_GUARD_BROWSER_SCRIPT,
  evaluateLayoutSnapshot,
  formatGuardReport,
  runLayoutGuardInPage,
} from './layout-guard.mjs';

export const FFMPEG_INSTALL_HINT =
  'ffmpeg with libx264 was not found. Falling back to Playwright WebM. Install ffmpeg (macOS: `brew install ffmpeg`, Linux: `apt-get install -y ffmpeg`) to export universal Safari/iOS H.264 MP4.';

const FFMPEG_CANDIDATES = [
  process.env.FFMPEG_PATH,
  'ffmpeg',
  '/opt/homebrew/bin/ffmpeg',
  '/usr/local/bin/ffmpeg',
  '/usr/bin/ffmpeg',
].filter(Boolean);

const CWEBP_CANDIDATES = [
  process.env.CWEBP_PATH,
  'cwebp',
  '/opt/homebrew/bin/cwebp',
  '/usr/local/bin/cwebp',
  '/usr/bin/cwebp',
].filter(Boolean);

export function detectFfmpeg({ requireH264 = true } = {}) {
  for (const bin of FFMPEG_CANDIDATES) {
    const ver = spawnSync(bin, ['-version'], { encoding: 'utf8', timeout: 5000 });
    if (ver.error || ver.status !== 0) continue;
    let hasH264 = true;
    let hasWebp = false;
    const enc = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 5000 });
    if (!enc.error && enc.status === 0) {
      hasH264 = /\blibx264\b/.test(enc.stdout);
      hasWebp = /\blibwebp\b/.test(enc.stdout);
    }
    if (requireH264 && !hasH264) continue;
    return {
      available: true,
      path: bin,
      hasH264,
      hasWebp,
      version: (ver.stdout.split('\n')[0] || '').trim(),
    };
  }
  return { available: false, path: null, hasH264: false, hasWebp: false, version: null };
}

export function detectCwebp() {
  for (const bin of CWEBP_CANDIDATES) {
    const res = spawnSync(bin, ['-version'], { encoding: 'utf8', timeout: 5000 });
    if (!res.error && res.status === 0) {
      return { available: true, path: bin, version: res.stdout.trim() };
    }
  }
  return { available: false, path: null, version: null };
}

export function buildFfmpegMp4Args({ framesPattern, outMp4, fps = 30, crf = 23, preset = 'medium' }) {
  return [
    '-y',
    '-framerate', String(fps),
    '-i', framesPattern,
    '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
    '-c:v', 'libx264',
    '-preset', preset,
    '-crf', String(crf),
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-an',
    outMp4,
  ];
}

export async function convertPngToWebp(pngPath, webpPath, { quality = 88, lossless = false } = {}) {
  await mkdir(dirname(webpPath), { recursive: true });
  const cwebp = detectCwebp();
  if (cwebp.available) {
    const args = lossless
      ? ['-lossless', '-q', String(quality), pngPath, '-o', webpPath]
      : ['-q', String(quality), '-m', '5', pngPath, '-o', webpPath];
    const res = spawnSync(cwebp.path, args, { encoding: 'utf8', timeout: 30_000 });
    if (res.status === 0) {
      const info = await lstat(webpPath);
      return { encoder: 'cwebp', path: webpPath, bytes: info.size };
    }
  }

  const ffmpeg = detectFfmpeg({ requireH264: false });
  if (ffmpeg.available && ffmpeg.hasWebp) {
    const args = ['-y', '-i', pngPath, '-c:v', 'libwebp', '-quality', String(quality), ...(lossless ? ['-lossless', '1'] : []), webpPath];
    const res = spawnSync(ffmpeg.path, args, { encoding: 'utf8', timeout: 30_000 });
    if (res.status === 0) {
      const info = await lstat(webpPath);
      return { encoder: 'ffmpeg', path: webpPath, bytes: info.size };
    }
  }

  return null;
}

async function tryImportNodePlaywright() {
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(pkg);
      if (mod?.chromium) return { pkg, chromium: mod.chromium };
    } catch {
      // Fall through to next option
    }
  }
  return null;
}

async function launchNodeChromium(chromium) {
  const options = [{ channel: 'chrome' }, {}];
  if (process.platform === 'darwin') {
    const cacheDir = join(homedir(), 'Library', 'Caches', 'ms-playwright');
    const args = ['--single-process', '--no-zygote', '--disable-gpu'];
    options.push({ channel: 'chrome', args });
    try {
      const entries = (await readdir(cacheDir)).filter(name => name.startsWith('chromium_headless_shell-')).sort().reverse();
      for (const folder of entries) {
        const subDir = join(cacheDir, folder);
        const children = await readdir(subDir);
        const shellDir = children.find(name => name.startsWith('chrome-headless-shell'));
        if (shellDir) {
          options.push({ executablePath: join(subDir, shellDir, 'chrome-headless-shell'), args });
        }
      }
    } catch {
      // Cache dir optional
    }
  }

  const errors = [];
  for (const opt of options) {
    try {
      return await chromium.launch(opt);
    } catch (error) {
      errors.push(String(error.message || error).split('\n')[0]);
    }
  }
  throw new Error(`No available Chromium for Node Playwright: ${errors.join('; ')}`);
}

// Inline Python Playwright runner used automatically when Node playwright package is not installed.
export const PYTHON_BRIDGE_SCRIPT = `
import base64
import json
import os
import re
import sys
from pathlib import Path
from playwright.sync_api import Error, sync_playwright

def launch(chromium):
    options = [{"channel": "chrome"}, {}]
    if sys.platform == "darwin":
        cache = Path.home() / "Library" / "Caches" / "ms-playwright"
        binaries = sorted(
            cache.glob("chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell"),
            key=lambda path: int(path.parents[1].name.rsplit("-", 1)[1]),
            reverse=True,
        )
        args = ["--single-process", "--no-zygote", "--disable-gpu"]
        options.append({"channel": "chrome", "args": args})
        options.extend({"executable_path": str(path), "args": args} for path in binaries)
    errors = []
    for option in options:
        try:
            return chromium.launch(**option)
        except Error as err:
            errors.append(str(err).splitlines()[0])
    raise RuntimeError("No available Chromium: " + "; ".join(errors))

def wait_ready(page):
    page.evaluate("""async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const imgs = Array.from(document.images || []);
        await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(res => {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
        })));
    }""")

def encode_webp_in_browser(page, png_path, webp_path, quality):
    b64_png = base64.b64encode(Path(png_path).read_bytes()).decode("ascii")
    data_url = page.evaluate("""async ({ b64, quality }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return canvas.toDataURL('image/webp', quality / 100);
    }""", {"b64": b64_png, "quality": quality})
    prefix = "data:image/webp;base64,"
    if not data_url.startswith(prefix):
        raise RuntimeError("Browser failed to encode WebP canvas")
    Path(webp_path).parent.mkdir(parents=True, exist_ok=True)
    Path(webp_path).write_bytes(base64.b64decode(data_url[len(prefix):]))

def run_jobs(payload):
    guard_script = payload["guardScript"]
    jobs = payload["jobs"]
    results = []
    with sync_playwright() as p:
        browser = launch(p.chromium)
        try:
            for job in jobs:
                mode = job["mode"]
                width = int(job["width"])
                height = int(job["height"])
                dpr = float(job.get("dpr", 2))
                offline = bool(job.get("offline", True))
                context_kwargs = {
                    "viewport": {"width": width, "height": height},
                    "device_scale_factor": dpr,
                }
                if mode == "video-webm":
                    context_kwargs["record_video_dir"] = str(job["videoDir"])
                    context_kwargs["record_video_size"] = {"width": width, "height": height}
                context = browser.new_context(**context_kwargs)
                page = context.new_page()
                if offline:
                    page.route(re.compile(r"^https?://"), lambda route: route.abort())
                errors = []
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)

                uri = Path(job["htmlPath"]).resolve().as_uri()
                page.goto(uri, wait_until="load")
                wait_ready(page)

                snapshot = None
                auto_fit_log = []
                if job.get("guard") or job.get("autoFit"):
                    page.evaluate(guard_script)
                    if job.get("autoFit"):
                        auto_fit_log = page.evaluate("(opts) => window.__vskLayoutGuard.autoFitHeadlines(opts)", job.get("guardOptions") or {})

                if mode == "still":
                    if job.get("guard"):
                        snapshot = page.evaluate("(opts) => window.__vskLayoutGuard.collectSnapshot(opts)", job.get("guardOptions") or {})
                        snapshot["autoFit"] = auto_fit_log
                    out_png = str(job["outPng"])
                    Path(out_png).parent.mkdir(parents=True, exist_ok=True)
                    page.screenshot(
                        path=out_png,
                        animations="disabled",
                        omit_background=bool(job.get("omitBackground", False)),
                        full_page=bool(job.get("fullPage", False)),
                    )
                    if job.get("browserWebpPath"):
                        encode_webp_in_browser(page, out_png, str(job["browserWebpPath"]), int(job.get("webpQuality", 88)))
                    results.append({"id": job.get("id"), "snapshot": snapshot, "errors": errors, "driver": "python-playwright"})

                elif mode == "video-frames":
                    fps = int(job["fps"])
                    duration = float(job["durationSec"])
                    total_frames = max(1, round(duration * fps))
                    frames_dir = Path(job["framesDir"])
                    frames_dir.mkdir(parents=True, exist_ok=True)
                    poster_idx = min(total_frames - 1, max(0, round(float(job.get("posterTimeSec", duration * 0.5)) * fps)))
                    timeline_expr = job.get("timelineExpr") or "window.__timelines && window.__timelines.main"

                    for i in range(total_frames):
                        t = i / fps
                        page.evaluate("""({ t, expr }) => {
                            try {
                                const tl = Function('return (' + expr + ')')();
                                if (tl && typeof tl.pause === 'function') tl.pause();
                                if (tl && typeof tl.time === 'function') { tl.time(t, false); return; }
                            } catch (e) {}
                            if (typeof window.__seekFrame === 'function') { window.__seekFrame(t); return; }
                            if (document.getAnimations) {
                                for (const anim of document.getAnimations()) {
                                    try { anim.pause(); anim.currentTime = t * 1000; } catch (e) {}
                                }
                            }
                        }""", {"t": t, "expr": timeline_expr})
                        frame_path = frames_dir / f"frame-{i:05d}.png"
                        page.screenshot(path=str(frame_path))
                        if i == poster_idx:
                            if job.get("guard"):
                                page.evaluate(guard_script)
                                snapshot = page.evaluate("(opts) => window.__vskLayoutGuard.collectSnapshot(opts)", job.get("guardOptions") or {})
                                snapshot["autoFit"] = auto_fit_log
                            if job.get("outPosterPng"):
                                out_poster_png = str(job["outPosterPng"])
                                Path(out_poster_png).parent.mkdir(parents=True, exist_ok=True)
                                Path(out_poster_png).write_bytes(frame_path.read_bytes())
                                if job.get("browserPosterWebpPath"):
                                    encode_webp_in_browser(page, out_poster_png, str(job["browserPosterWebpPath"]), int(job.get("webpQuality", 88)))
                    results.append({"id": job.get("id"), "totalFrames": total_frames, "snapshot": snapshot, "errors": errors, "driver": "python-playwright"})

                elif mode == "video-webm":
                    duration_ms = max(250, int(float(job["durationSec"]) * 1000))
                    poster_ms = min(duration_ms, max(0, int(float(job.get("posterTimeSec", float(job["durationSec"]) * 0.5)) * 1000)))
                    page.wait_for_timeout(poster_ms)
                    if job.get("guard"):
                        page.evaluate(guard_script)
                        snapshot = page.evaluate("(opts) => window.__vskLayoutGuard.collectSnapshot(opts)", job.get("guardOptions") or {})
                        snapshot["autoFit"] = auto_fit_log
                    if job.get("outPosterPng"):
                        out_poster_png = str(job["outPosterPng"])
                        Path(out_poster_png).parent.mkdir(parents=True, exist_ok=True)
                        page.screenshot(path=out_poster_png)
                        if job.get("browserPosterWebpPath"):
                            encode_webp_in_browser(page, out_poster_png, str(job["browserPosterWebpPath"]), int(job.get("webpQuality", 88)))
                    remaining = max(0, duration_ms - poster_ms)
                    if remaining:
                        page.wait_for_timeout(remaining)
                    raw_video_path = page.video.path() if page.video else None
                    video_path = str(raw_video_path) if raw_video_path is not None else None
                    page.close()
                    context.close()
                    results.append({"id": job.get("id"), "videoPath": video_path, "snapshot": snapshot, "errors": errors, "driver": "python-playwright"})
                    continue

                page.close()
                context.close()
        finally:
            browser.close()
    return results

def serialize_results(out):
    return json.dumps(out, default=str)

def main():
    payload = json.loads(Path(sys.argv[1]).read_text("utf-8"))
    out = run_jobs(payload)
    print(serialize_results(out))

if __name__ == "__main__":
    main()
`;

async function runViaPythonBridge(jobs) {
  const python = process.env.PLAYWRIGHT_PYTHON || 'python3';
  const scratch = await mkdtemp(join(tmpdir(), 'vsk-py-bridge-'));
  try {
    const scriptPath = join(scratch, 'bridge.py');
    const payloadPath = join(scratch, 'payload.json');
    await writeFile(scriptPath, PYTHON_BRIDGE_SCRIPT, 'utf8');
    await writeFile(payloadPath, JSON.stringify({ guardScript: LAYOUT_GUARD_BROWSER_SCRIPT, jobs }), 'utf8');
    const res = spawnSync(python, [scriptPath, payloadPath], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: 300_000,
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
      throw new Error(`Python Playwright bridge failed: ${(res.stderr || res.stdout || '').trim()}`);
    }
    return JSON.parse(res.stdout);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function encodeWebpWithNodePage(page, pngPath, webpPath, quality) {
  const b64 = (await readFile(pngPath)).toString('base64');
  const dataUrl = await page.evaluate(async ({ b64Data, q }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64Data;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/webp', q / 100);
  }, { b64Data: b64, q: quality });
  const prefix = 'data:image/webp;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('Browser canvas failed to encode WebP');
  await mkdir(dirname(webpPath), { recursive: true });
  await writeFile(webpPath, Buffer.from(dataUrl.slice(prefix.length), 'base64'));
}

async function runViaNodePlaywright(nodePw, jobs) {
  const browser = await launchNodeChromium(nodePw.chromium);
  const results = [];
  try {
    for (const job of jobs) {
      const ctxOpts = {
        viewport: { width: job.width, height: job.height },
        deviceScaleFactor: job.dpr ?? 2,
      };
      if (job.mode === 'video-webm') {
        ctxOpts.recordVideo = { dir: job.videoDir, size: { width: job.width, height: job.height } };
      }
      const context = await browser.newContext(ctxOpts);
      const page = await context.newPage();
      if (job.offline !== false) {
        await page.route(/^https?:\/\//, route => route.abort());
      }
      const errors = [];
      page.on('pageerror', err => errors.push(String(err)));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

      await page.goto(pathToFileURL(resolve(job.htmlPath)).href, { waitUntil: 'load' });
      await page.evaluate(async () => {
        if (document.fonts?.ready) await document.fonts.ready;
        await Promise.all(Array.from(document.images || []).map(img => (
          img.complete ? Promise.resolve() : new Promise(r => {
            img.addEventListener('load', r, { once: true });
            img.addEventListener('error', r, { once: true });
          })
        )));
      });

      let guardReport = null;
      if (job.mode === 'still') {
        if (job.guard || job.autoFit) {
          guardReport = await runLayoutGuardInPage(page, { ...(job.guardOptions || {}), autoFit: Boolean(job.autoFit) });
        }
        await mkdir(dirname(job.outPng), { recursive: true });
        await page.screenshot({
          path: job.outPng,
          animations: 'disabled',
          omitBackground: Boolean(job.omitBackground),
          fullPage: Boolean(job.fullPage),
        });
        if (job.browserWebpPath) {
          await encodeWebpWithNodePage(page, job.outPng, job.browserWebpPath, job.webpQuality ?? 88);
        }
        results.push({ id: job.id, guardReport, errors, driver: `node-${nodePw.pkg}` });
      } else if (job.mode === 'video-frames') {
        const fps = job.fps;
        const totalFrames = Math.max(1, Math.round(job.durationSec * fps));
        const posterIdx = Math.min(totalFrames - 1, Math.max(0, Math.round((job.posterTimeSec ?? job.durationSec * 0.5) * fps)));
        await mkdir(job.framesDir, { recursive: true });
        const timelineExpr = job.timelineExpr || 'window.__timelines && window.__timelines.main';
        for (let i = 0; i < totalFrames; i++) {
          const t = i / fps;
          await page.evaluate(({ t: timeSec, expr }) => {
            try {
              const tl = Function('return (' + expr + ')')();
              if (tl && typeof tl.pause === 'function') tl.pause();
              if (tl && typeof tl.time === 'function') { tl.time(timeSec, false); return; }
            } catch { /* fallback */ }
            if (typeof window.__seekFrame === 'function') { window.__seekFrame(timeSec); return; }
            if (document.getAnimations) {
              for (const anim of document.getAnimations()) {
                try { anim.pause(); anim.currentTime = timeSec * 1000; } catch { /* ignore */ }
              }
            }
          }, { t, expr: timelineExpr });
          const framePath = join(job.framesDir, `frame-${String(i).padStart(5, '0')}.png`);
          await page.screenshot({ path: framePath });
          if (i === posterIdx) {
            if (job.guard) {
              guardReport = await runLayoutGuardInPage(page, { ...(job.guardOptions || {}), autoFit: Boolean(job.autoFit) });
            }
            if (job.outPosterPng) {
              await mkdir(dirname(job.outPosterPng), { recursive: true });
              await copyFile(framePath, job.outPosterPng);
              if (job.browserPosterWebpPath) {
                await encodeWebpWithNodePage(page, job.outPosterPng, job.browserPosterWebpPath, job.webpQuality ?? 88);
              }
            }
          }
        }
        results.push({ id: job.id, totalFrames, guardReport, errors, driver: `node-${nodePw.pkg}` });
      } else if (job.mode === 'video-webm') {
        const durationMs = Math.max(250, Math.round(job.durationSec * 1000));
        const posterMs = Math.min(durationMs, Math.max(0, Math.round((job.posterTimeSec ?? job.durationSec * 0.5) * 1000)));
        await page.waitForTimeout(posterMs);
        if (job.guard) {
          guardReport = await runLayoutGuardInPage(page, { ...(job.guardOptions || {}), autoFit: Boolean(job.autoFit) });
        }
        if (job.outPosterPng) {
          await mkdir(dirname(job.outPosterPng), { recursive: true });
          await page.screenshot({ path: job.outPosterPng });
          if (job.browserPosterWebpPath) {
            await encodeWebpWithNodePage(page, job.outPosterPng, job.browserPosterWebpPath, job.webpQuality ?? 88);
          }
        }
        const remaining = Math.max(0, durationMs - posterMs);
        if (remaining) await page.waitForTimeout(remaining);
        const video = page.video();
        await page.close();
        await context.close();
        const rawVideoPath = video ? await video.path() : null;
        const videoPath = rawVideoPath != null ? String(rawVideoPath) : null;
        results.push({ id: job.id, videoPath, guardReport, errors, driver: `node-${nodePw.pkg}` });
        continue;
      }

      await page.close();
      await context.close();
    }
  } finally {
    await browser.close();
  }
  return results;
}

async function executeBrowserJobs(jobs) {
  const nodePw = await tryImportNodePlaywright();
  if (nodePw) {
    return runViaNodePlaywright(nodePw, jobs);
  }
  return runViaPythonBridge(jobs);
}

export async function renderStillBatch(items) {
  const hasExternalWebp = detectCwebp().available || detectFfmpeg({ requireH264: false }).hasWebp;
  const scratch = await mkdtemp(join(tmpdir(), 'vsk-still-'));
  try {
    const jobs = items.map((item, idx) => {
      const pngPath = item.outPng ? resolve(item.outPng) : join(scratch, `still-${idx}.png`);
      const webpPath = item.outWebp ? resolve(item.outWebp) : null;
      return {
        id: item.id || `still-${idx}`,
        mode: 'still',
        htmlPath: resolve(item.htmlPath),
        width: item.width || 1080,
        height: item.height || 1080,
        dpr: item.dpr ?? 2,
        offline: item.offline !== false,
        omitBackground: Boolean(item.omitBackground),
        fullPage: Boolean(item.fullPage),
        autoFit: Boolean(item.autoFit),
        guard: item.guard !== false,
        guardOptions: item.safeZone ? { ...(item.guardOptions || {}), safeZone: item.safeZone } : (item.guardOptions || {}),
        outPng: pngPath,
        browserWebpPath: webpPath && !hasExternalWebp ? webpPath : null,
        webpQuality: item.webpQuality ?? 88,
        _meta: { item, pngPath, webpPath },
      };
    });

    const rawResults = await executeBrowserJobs(jobs);
    const outputs = [];

    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      const raw = rawResults[i];
      const { item, pngPath, webpPath } = job._meta;

      if (raw.errors?.length && item.failOnConsoleError !== false) {
        throw new Error(`Browser console/page error in ${item.htmlPath}: ${raw.errors.join('; ')}`);
      }

      const guardReport = raw.guardReport
        ? raw.guardReport
        : (raw.snapshot ? evaluateLayoutSnapshot(raw.snapshot, job.guardOptions) : null);

      if (guardReport && item.failOnGuard !== false && !guardReport.ok) {
        throw new Error(`${formatGuardReport(guardReport)}\nFile: ${item.htmlPath}`);
      }

      let webpBytes = null;
      if (webpPath) {
        if (hasExternalWebp) {
          const converted = await convertPngToWebp(pngPath, webpPath, { quality: job.webpQuality });
          webpBytes = converted?.bytes ?? null;
        } else {
          webpBytes = (await lstat(webpPath)).size;
        }
      }

      const pngBytes = (await lstat(pngPath)).size;
      outputs.push({
        id: job.id,
        pngPath: item.outPng ? pngPath : null,
        webpPath,
        width: job.width,
        height: job.height,
        dpr: job.dpr,
        pngBytes,
        webpBytes,
        guardReport,
        driver: raw.driver,
      });
    }
    return outputs;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

export async function renderStill(options) {
  const [result] = await renderStillBatch([options]);
  return result;
}

export async function renderVideo({
  htmlPath,
  outMp4,
  outWebm,
  outPosterWebp,
  outPosterPng,
  width = 1080,
  height = 1920,
  fps = 30,
  durationSec = 6,
  dpr = 1,
  timelineExpr = 'window.__timelines && window.__timelines.main',
  guard = true,
  autoFit = false,
  safeZone,
  guardOptions = {},
  failOnGuard = true,
  crf = 23,
  posterTimeSec,
  webpQuality = 88,
  forceFallbackWebm = false,
}) {
  const ffmpeg = forceFallbackWebm ? { available: false, path: null } : detectFfmpeg({ requireH264: true });
  const hasExternalWebp = detectCwebp().available || detectFfmpeg({ requireH264: false }).hasWebp;
  const scratch = await mkdtemp(join(tmpdir(), 'vsk-video-'));
  const resolvedPosterPng = outPosterPng ? resolve(outPosterPng) : (outPosterWebp ? join(scratch, 'poster.png') : null);
  const resolvedPosterWebp = outPosterWebp ? resolve(outPosterWebp) : null;
  const mergedGuardOpts = safeZone ? { ...guardOptions, safeZone } : guardOptions;

  try {
    if (ffmpeg.available && outMp4) {
      const framesDir = join(scratch, 'frames');
      const [raw] = await executeBrowserJobs([{
        id: 'video-frames',
        mode: 'video-frames',
        htmlPath: resolve(htmlPath),
        width,
        height,
        dpr,
        fps,
        durationSec,
        posterTimeSec: posterTimeSec ?? durationSec * 0.5,
        timelineExpr,
        framesDir,
        guard,
        autoFit,
        guardOptions: mergedGuardOpts,
        outPosterPng: resolvedPosterPng,
        browserPosterWebpPath: resolvedPosterWebp && !hasExternalWebp ? resolvedPosterWebp : null,
        webpQuality,
      }]);

      const guardReport = raw.guardReport
        ? raw.guardReport
        : (raw.snapshot ? evaluateLayoutSnapshot(raw.snapshot, mergedGuardOpts) : null);

      if (guardReport && failOnGuard && !guardReport.ok) {
        throw new Error(`${formatGuardReport(guardReport)}\nFile: ${htmlPath}`);
      }

      const resolvedOutMp4 = resolve(outMp4);
      await mkdir(dirname(resolvedOutMp4), { recursive: true });
      const ffmpegArgs = buildFfmpegMp4Args({
        framesPattern: join(framesDir, 'frame-%05d.png'),
        outMp4: resolvedOutMp4,
        fps,
        crf,
      });
      const enc = spawnSync(ffmpeg.path, ffmpegArgs, { encoding: 'utf8', timeout: 240_000 });
      if (enc.error) throw enc.error;
      if (enc.status !== 0) {
        throw new Error(`ffmpeg MP4 encoding failed: ${(enc.stderr || enc.stdout || '').trim()}`);
      }

      let posterWebpBytes = null;
      if (resolvedPosterWebp && resolvedPosterPng) {
        if (hasExternalWebp) {
          const conv = await convertPngToWebp(resolvedPosterPng, resolvedPosterWebp, { quality: webpQuality });
          posterWebpBytes = conv?.bytes ?? null;
        } else {
          posterWebpBytes = (await lstat(resolvedPosterWebp)).size;
        }
      }

      const videoBytes = (await lstat(resolvedOutMp4)).size;
      return {
        format: 'mp4',
        fallback: false,
        videoPath: resolvedOutMp4,
        videoBytes,
        posterPngPath: outPosterPng ? resolvedPosterPng : null,
        posterWebpPath: resolvedPosterWebp,
        posterWebpBytes,
        fps,
        durationSec,
        totalFrames: raw.totalFrames,
        width,
        height,
        guardReport,
        driver: raw.driver,
        installHint: null,
      };
    }

    // Graceful degradation when ffmpeg/libx264 is unavailable: record WebM via Playwright.
    const videoDir = join(scratch, 'webm');
    await mkdir(videoDir, { recursive: true });
    const [raw] = await executeBrowserJobs([{
      id: 'video-webm',
      mode: 'video-webm',
      htmlPath: resolve(htmlPath),
      width,
      height,
      dpr: 1,
      durationSec,
      posterTimeSec: posterTimeSec ?? durationSec * 0.5,
      videoDir,
      guard,
      autoFit,
      guardOptions: mergedGuardOpts,
      outPosterPng: resolvedPosterPng,
      browserPosterWebpPath: resolvedPosterWebp && !hasExternalWebp ? resolvedPosterWebp : null,
      webpQuality,
    }]);

    const guardReport = raw.guardReport
      ? raw.guardReport
      : (raw.snapshot ? evaluateLayoutSnapshot(raw.snapshot, mergedGuardOpts) : null);

    if (guardReport && failOnGuard && !guardReport.ok) {
      throw new Error(`${formatGuardReport(guardReport)}\nFile: ${htmlPath}`);
    }

    const targetWebm = resolve(
      outWebm || (outMp4 ? outMp4.replace(/\.mp4$/i, '.webm') : join(dirname(resolve(htmlPath)), 'preview.webm')),
    );
    await mkdir(dirname(targetWebm), { recursive: true });
    if (!raw.videoPath) throw new Error('Playwright WebM fallback did not produce a video file');
    await copyFile(raw.videoPath, targetWebm);

    let posterWebpBytes = null;
    if (resolvedPosterWebp && resolvedPosterPng) {
      if (hasExternalWebp) {
        const conv = await convertPngToWebp(resolvedPosterPng, resolvedPosterWebp, { quality: webpQuality });
        posterWebpBytes = conv?.bytes ?? null;
      } else {
        posterWebpBytes = (await lstat(resolvedPosterWebp)).size;
      }
    }

    const videoBytes = (await lstat(targetWebm)).size;
    return {
      format: 'webm',
      fallback: true,
      videoPath: targetWebm,
      videoBytes,
      posterPngPath: outPosterPng ? resolvedPosterPng : null,
      posterWebpPath: resolvedPosterWebp,
      posterWebpBytes,
      fps,
      durationSec,
      width,
      height,
      guardReport,
      driver: raw.driver,
      installHint: FFMPEG_INSTALL_HINT,
    };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
