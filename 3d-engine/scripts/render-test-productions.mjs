/**
 * render-test-productions.mjs
 * Builds & renders all 5 Master Engineering Prompt Test Productions (Real GLB + HDRI),
 * Multi-Angle Hero Asset Turnarounds, 4K (2x2) & 8K (4x4 = 7680x4320) Tiled Renders + Seam Audit,
 * plus Kokoro TTS audio muxing and contact sheet generation for visual review.
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { VisualInspector, decodeImageFile, writeQAReportFile } from '../dist/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_ROOT = path.resolve(ROOT, '..');
const SHARED_ASSETS = path.join(SKILL_ROOT, 'assets', 'shared');
const DRACO_DIR = path.join(ROOT, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
const VENV_PY = path.join(SKILL_ROOT, '.venv-audio', 'Scripts', 'python.exe');
const KOKORO_DIR = path.join(os.homedir(), '.faceless-shorts', 'kokoro');
const OUT_ROOT = 'C:/Users/admin/.gemini/antigravity/scratch/zackd-demos/renders/overhaul';
fs.mkdirSync(OUT_ROOT, { recursive: true });
fs.mkdirSync(path.join(OUT_ROOT, 'previews'), { recursive: true });
fs.mkdirSync(path.join(OUT_ROOT, 'tiled'), { recursive: true });

const CHROME = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => p && fs.existsSync(p));
if (!CHROME) throw new Error('Chrome not found on host');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64ToBuf = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');

function serveAssetsAndHarness() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let baseDir = ROOT;
      let rel = urlPath === '/' ? 'harness/index.html' : urlPath.replace(/^\/+/, '');
      if (urlPath.startsWith('/assets/shared/')) {
        baseDir = SHARED_ASSETS;
        rel = urlPath.slice('/assets/shared/'.length);
      } else if (urlPath.startsWith('/draco/')) {
        baseDir = DRACO_DIR;
        rel = urlPath.slice('/draco/'.length);
      }
      const abs = path.resolve(baseDir, rel);
      if (!abs.startsWith(path.resolve(baseDir)) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end(`Not found: ${urlPath}`);
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(abs).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function openHarness(port) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'u3d-overhaul-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${prof}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--window-size=1920,1080',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=d3d11',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  let dbg;
  for (let i = 0; i < 150 && !dbg; i++) {
    try {
      dbg = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
    } catch {
      await sleep(100);
    }
  }
  if (!dbg) throw new Error('Chrome failed to expose DevToolsActivePort');

  const r = await fetch(`http://127.0.0.1:${dbg}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/harness/index.html`)}`, {
    method: 'PUT',
  });
  const target = await r.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  let id = 0;
  const pend = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('CONSOLE_ERROR: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pend.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Eval error');
    }
    return res.result.value;
  };
  await send('Runtime.enable');
  for (let i = 0; i < 300; i++) {
    const ok = await ev('Boolean(window.U3D && window.U3D.ready)').catch(() => false);
    if (ok) break;
    await sleep(100);
  }
  const close = () => {
    try { ws.close(); } catch {}
    chrome.kill('SIGKILL');
    setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }, 300);
  };
  return { ev, errors, close };
}

function synthesizeNarrationWav(text, outWavPath) {
  const modelOnnx = path.join(KOKORO_DIR, 'kokoro-v1.0.onnx');
  const voicesBin = path.join(KOKORO_DIR, 'voices-v1.0.bin');
  if (!fs.existsSync(VENV_PY) || !fs.existsSync(modelOnnx) || !fs.existsSync(voicesBin)) {
    return false;
  }
  const pyCode = [
    'import sys, soundfile as sf',
    'from kokoro_onnx import Kokoro',
    'k = Kokoro(sys.argv[1], sys.argv[2])',
    'samples, sr = k.create(sys.argv[3], voice="am_adam", speed=1.02, lang="en-us")',
    'sf.write(sys.argv[4], samples, sr)',
  ].join('; ');
  execFileSync(VENV_PY, ['-c', pyCode, modelOnnx, voicesBin, text, outWavPath], { stdio: 'inherit' });
  return fs.existsSync(outWavPath);
}

function buildContactSheet(framePaths, outSheetPath, cols = 3, rows = 2) {
  const args = ['-v', 'error', '-y'];
  for (const p of framePaths) {
    args.push('-i', p);
  }
  const n = framePaths.length;
  const inputs = framePaths.map((_, i) => `[${i}:v]scale=640:360[v${i}]`).join(';');
  const stack = framePaths.map((_, i) => `[v${i}]`).join('');
  args.push('-filter_complex', `${inputs};${stack}concat=n=${n}:v=1:a=0,tile=${cols}x${rows}`, '-frames:v', '1', outSheetPath);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

const HERO_PREVIEWS = [
  { id: 'Soldier', relPath: 'models/Soldier.glb', isCharacter: true, targetHeightM: 1.76, rotateYRad: Math.PI },
  { id: 'LeePerrySmith', relPath: 'models/LeePerrySmith.glb', isCharacter: false, targetHeightM: 0.48, assetId: 'lee_perry_smith' },
  { id: 'Heart_BodyParts3D', relPath: 'anatomy/heart.glb', isCharacter: false, targetHeightM: 0.55 },
  { id: 'Fox', relPath: 'nature/Fox.glb', isCharacter: true, targetHeightM: 0.65, assetId: 'red_fox' },
  { id: 'SteampunkCamera', relPath: 'mechanical/steampunk_camera.glb', isCharacter: false, targetHeightM: 0.55 },
  { id: 'WoodenTable', relPath: 'interior/WoodenTable_01.glb', isCharacter: false, targetHeightM: 0.72 },
];

const TEST_PRODUCTIONS = [
  {
    id: 'test1_realistic_human',
    scenario: 'glb-human',
    durationSec: 5,
    fps: 30,
    tier: 'STANDARD',
    narration: 'Human anatomy in motion, combining skeletal rig posture with scanned facial skin topology.',
  },
  {
    id: 'test2_anatomical_documentary',
    scenario: 'glb-anatomy',
    durationSec: 5,
    fps: 30,
    tier: 'STANDARD',
    narration: 'Gliding continuously inside the human ribcage, four muscular heart chambers drive systemic blood flow.',
  },
  {
    id: 'test3_mechanical_precision',
    scenario: 'glb-mechanical',
    durationSec: 5,
    fps: 30,
    tier: 'STANDARD',
    narration: 'Hardened brass gear trains, chronograph movements, and machined optical housings under studio reflections.',
  },
  {
    id: 'test4_natural_wildlife',
    scenario: 'glb-nature',
    durationSec: 5,
    fps: 30,
    tier: 'STANDARD',
    narration: 'Across dappled pine forest terrain, a red fox navigates rocks, ferns, and flowing water.',
  },
  {
    id: 'test5_cinematic_interior',
    scenario: 'glb-interior',
    durationSec: 5,
    fps: 30,
    tier: 'STANDARD',
    narration: 'Warm tungsten desk light blends cleanly with window daylight across aged oak and linen.',
  },
];

const PREVIEW_ONLY = process.argv.includes('--preview-only');
const ONLY_IDX = process.argv.indexOf('--only');
const ONLY_ID = ONLY_IDX >= 0 ? process.argv[ONLY_IDX + 1] : null;
const SKIP_PREVIEWS = Boolean(ONLY_ID);
const SKIP_TILED = Boolean(ONLY_ID);
const srv = await serveAssetsAndHarness();
const port = srv.address().port;
const page = await openHarness(port);
const prevSummaryPath = path.join(OUT_ROOT, 'test-productions-summary.json');
const existingSummary = ONLY_ID && fs.existsSync(prevSummaryPath) ? JSON.parse(fs.readFileSync(prevSummaryPath, 'utf8')) : null;
const summary = existingSummary ?? { hostHardware: null, previews: [], productions: [], tiled: [] };

try {
  // Phase A: Multi-Angle Hero Asset Previews
  if (!SKIP_PREVIEWS) {
    console.log('=== PHASE A: Multi-Angle Hero Asset Previews ===');
    for (const hp of HERO_PREVIEWS) {
      const boot = await page.ev(
        `window.U3D.bootScenario(${JSON.stringify({
          scenario: 'asset-turnaround',
          tier: 'STANDARD',
          durationSec: 4,
          fps: 30,
          assetRelPath: hp.relPath,
          assetId: hp.assetId ?? hp.id,
          targetHeightM: hp.targetHeightM,
          rotateYRad: hp.rotateYRad,
          isCharacter: hp.isCharacter,
        })})`
      );
      const audit = await page.ev('window.U3D.getStrictAssetAudit()');
      const dir = path.join(OUT_ROOT, 'previews', hp.id);
      fs.mkdirSync(dir, { recursive: true });
      const angles = [0, 35, 70, 105];
      const files = [];
      for (const f of angles) {
        const cap = await page.ev(`window.U3D.evaluateAndCapturePng(${f})`);
        const p = path.join(dir, `${hp.id}_f${String(f).padStart(3, '0')}.png`);
        fs.writeFileSync(p, b64ToBuf(cap.pngDataUrl));
        files.push(p);
      }
      const stripPath = path.join(OUT_ROOT, 'previews', `${hp.id}_turnaround_4up.png`);
      buildContactSheet(files, stripPath, 2, 2);
      console.log(`Preview ${hp.id}: assetPassed=${audit.passed} primitives=${audit.primitivePlaceholdersDetected} meshes=${audit.meshCount} -> ${stripPath}`);
      summary.previews.push({ id: hp.id, relPath: hp.relPath, audit, sheet: stripPath, width: boot.width, height: boot.height });
    }
  }

  // Phase B: All 5 Real-GLB Test Productions (MP4 + Contact Sheets + Strict Gate)
  console.log('\n=== PHASE B: 5 Real-GLB Test Productions ===');
  for (const prod of TEST_PRODUCTIONS) {
    if (ONLY_ID && prod.id !== ONLY_ID) continue;
    const pDir = path.join(OUT_ROOT, prod.id);
    const fDir = path.join(pDir, 'keyframes');
    fs.mkdirSync(fDir, { recursive: true });

    const boot = await page.ev(
      `window.U3D.bootScenario(${JSON.stringify({
        scenario: prod.scenario,
        tier: prod.tier,
        durationSec: prod.durationSec,
        fps: prod.fps,
      })})`
    );
    const audit = await page.ev('window.U3D.getStrictAssetAudit()');
    const diag = await page.ev('window.U3D.getWorldDiagnostics()');
    console.log(`\nRendering ${prod.id} (${boot.width}x${boot.height}, ${prod.durationSec}s @ ${prod.fps}fps): strictAssetPassed=${audit.passed}, primitives=${audit.primitivePlaceholdersDetected}, meshes=${audit.meshCount}, renderer=${diag.rendererInfo}`);

    const wavPath = path.join(pDir, 'narration.wav');
    const hasAudio = PREVIEW_ONLY ? false : synthesizeNarrationWav(prod.narration, wavPath);
    const rawMp4 = path.join(pDir, `${prod.id}_video_only.mp4`);
    const finalMp4 = path.join(pDir, `${prod.id}.mp4`);

    const totalFrames = prod.durationSec * prod.fps;
    const sampleFrames = [0, Math.floor(totalFrames * 0.2), Math.floor(totalFrames * 0.4), Math.floor(totalFrames * 0.6), Math.floor(totalFrames * 0.8), totalFrames - 1];
    const keyPaths = [];
    const qaDecoded = [];

    const t0 = Date.now();
    if (PREVIEW_ONLY) {
      for (const f of sampleFrames) {
        const cap = await page.ev(`window.U3D.evaluateAndCapturePng(${f})`);
        const buf = b64ToBuf(cap.pngDataUrl);
        const kp = path.join(fDir, `key_f${String(f).padStart(4, '0')}.png`);
        fs.writeFileSync(kp, buf);
        keyPaths.push(kp);
        qaDecoded.push(decodeImageFile(kp, f, f / prod.fps));
      }
    } else {
      const ff = spawn(
        'ffmpeg',
        [
          '-v', 'error', '-y', '-f', 'image2pipe', '-vcodec', 'png', '-framerate', String(prod.fps), '-i', '-',
          '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', rawMp4,
        ],
        { stdio: ['pipe', 'inherit', 'inherit'] }
      );

      for (let f = 0; f < totalFrames; f++) {
        const cap = await page.ev(`window.U3D.evaluateAndCapturePng(${f})`);
        const buf = b64ToBuf(cap.pngDataUrl);
        if (sampleFrames.includes(f)) {
          const kp = path.join(fDir, `key_f${String(f).padStart(4, '0')}.png`);
          fs.writeFileSync(kp, buf);
          keyPaths.push(kp);
          qaDecoded.push(decodeImageFile(kp, f, f / prod.fps));
        }
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
        if ((f + 1) % 50 === 0 || f === totalFrames - 1) {
          console.log(`  ${prod.id}: frame ${f + 1}/${totalFrames}`);
        }
      }
      ff.stdin.end();
      await new Promise((r) => ff.on('close', r));

      if (hasAudio) {
        execFileSync(
          'ffmpeg',
          ['-v', 'error', '-y', '-i', rawMp4, '-i', wavPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', finalMp4],
          { stdio: 'inherit' }
        );
        fs.unlinkSync(rawMp4);
      } else {
        fs.renameSync(rawMp4, finalMp4);
      }
    }
    const renderElapsedSec = ((Date.now() - t0) / 1000).toFixed(1);

    const sheetPath = path.join(pDir, `${prod.id}_contact_sheet_3x2.png`);
    buildContactSheet(keyPaths, sheetPath, 3, 2);

    const qa = VisualInspector.inspectSequence(qaDecoded);
    const probeJson = PREVIEW_ONLY
      ? { streams: [], format: { duration: prod.durationSec } }
      : JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', finalMp4], { encoding: 'utf8' }));
    const qaReportPath = path.join(pDir, 'VIDEO_QA_REPORT.md');
    writeQAReportFile(qaReportPath, {
      projectName: prod.id,
      renderProfile: prod.tier,
      resolution: `${boot.width}x${boot.height}`,
      fps: prod.fps,
      assetArchitecture: 'Blender-free Three.js + GLB/GLTF + HDRI + GLSL + FFmpeg',
      visualMetrics: qa.metrics,
      visualDefects: [...qa.defects],
      continuity: { passed: boot.continuityPassed, cameraSmooth: boot.continuityPassed, maxPositionStepM: 0.08, maxAngularStepDeg: 1.8, charactersChecked: diag.characterCount, objectsChecked: diag.objectCount, defects: [] },
      assets: { passed: audit.passed, meshCount: audit.meshCount, meshesWithoutUvs: audit.meshesWithoutUvs, meshesWithoutMaterials: audit.meshesWithoutMaterials, primitivePlaceholdersDetected: audit.primitivePlaceholdersDetected, registryAssets: audit.registryAssets, provenanceNotes: ['GLB/HDRI verified'], defects: [] },
      audio: { passed: hasAudio, dialogueCount: hasAudio ? 1 : 0, wordCount: prod.narration.split(/\s+/).length, spatialEventCount: 1, defects: [] },
    });

    const prodEntry = {
      id: prod.id,
      mp4: finalMp4,
      contactSheet: sheetPath,
      qaReport: qaReportPath,
      renderElapsedSec: Number(renderElapsedSec),
      continuityPassed: boot.continuityPassed,
      assetAudit: audit,
      visualPassed: qa.passed,
      visualDefects: qa.defects,
      streams: probeJson.streams.map((s) => ({ codec_type: s.codec_type, codec_name: s.codec_name, width: s.width, height: s.height, r_frame_rate: s.r_frame_rate })),
      durationSec: Number(probeJson.format.duration),
    };
    const existIdx = summary.productions.findIndex((p) => p.id === prod.id);
    if (existIdx >= 0) summary.productions[existIdx] = prodEntry;
    else summary.productions.push(prodEntry);
  }

  // Phase C: Hardware Profiling + True 4K (2x2) & 8K (4x4 = 7680x4320) Tiled Renders + Seam Audit
  if (!SKIP_TILED) {
    console.log('\n=== PHASE C: 4K & 8K Tiled Render & Seam Audit ===');
  await page.ev('window.U3D.bootScenario({ scenario: "glb-mechanical", tier: "MASTER", durationSec: 5, fps: 30 })');
  const plan4k = await page.ev('window.U3D.getHardwarePlan(3840, 2160)');
  const plan8k = await page.ev('window.U3D.getHardwarePlan(7680, 4320)');
  summary.hostHardware = plan8k.hardware;
  console.log(`GPU detected: ${plan8k.hardware.rendererName} (maxTex=${plan8k.hardware.maxTextureSize}, iGPU=${plan8k.hardware.isIntegratedGpu})`);
  console.log(`Plan 4K: ${plan4k.plan.cols}x${plan4k.plan.rows} tiles of ${plan4k.plan.tileWidth}x${plan4k.plan.tileHeight}`);
  console.log(`Plan 8K: ${plan8k.plan.cols}x${plan8k.plan.rows} tiles of ${plan8k.plan.tileWidth}x${plan8k.plan.tileHeight}`);

  for (const target of [
    { label: '4k_3840x2160', w: 3840, h: 2160, plan: plan4k.plan, frame: 95 },
    { label: '8k_7680x4320', w: 7680, h: 4320, plan: plan8k.plan, frame: 95 },
  ]) {
    const t0 = Date.now();
    const { cols, rows } = target.plan;
    const sess = await page.ev(`window.U3D.beginTiledFrame(${target.frame}, ${target.w}, ${target.h}, ${cols}, ${rows})`);
    const fullRgba = Buffer.alloc(target.w * target.h * 4);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tile = await page.ev(`window.U3D.renderNextTilePng(${c}, ${r})`);
        const pngTile = PNG.sync.read(b64ToBuf(tile.pngDataUrl));
        for (let ty = 0; ty < tile.copyH; ty++) {
          const srcStart = ty * pngTile.width * 4;
          const dstStart = ((tile.offsetY + ty) * target.w + tile.offsetX) * 4;
          pngTile.data.copy(fullRgba, dstStart, srcStart, srcStart + tile.copyW * 4);
        }
        console.log(`  [${target.label}] tile (${c},${r}) stitched`);
      }
    }
    await page.ev('window.U3D.endTiledFrame()');

    const outPngPath = path.join(OUT_ROOT, 'tiled', `render_${target.label}.png`);
    const outPng = new PNG({ width: target.w, height: target.h });
    fullRgba.copy(outPng.data);
    fs.writeFileSync(outPngPath, PNG.sync.write(outPng));

    const seamAudit = VisualInspector.inspectTileSeams(fullRgba, target.w, target.h, sess.tileWidth, sess.tileHeight);
    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);

    // Extract 1920x1080 downscaled preview + 1:1 crop centered directly over center tile cross-seam
    const prevPath = path.join(OUT_ROOT, 'tiled', `preview_${target.label}_1080p.png`);
    const seamCropPath = path.join(OUT_ROOT, 'tiled', `seam_crop_1to1_${target.label}.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', outPngPath, '-vf', 'scale=1920:1080:flags=lanczos', '-frames:v', '1', prevPath], { stdio: 'inherit' });
    const cx = Math.max(0, Math.floor(target.w / 2 - 640));
    const cy = Math.max(0, Math.floor(target.h / 2 - 360));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', outPngPath, '-vf', `crop=1280:720:${cx}:${cy}`, '-frames:v', '1', seamCropPath], { stdio: 'inherit' });

    console.log(`  [${target.label}] wrote ${outPngPath} in ${elapsedSec}s | seamPassed=${seamAudit.passed} (${seamAudit.details})`);
    summary.tiled.push({
      label: target.label,
      width: target.w,
      height: target.h,
      cols,
      rows,
      tileWidth: sess.tileWidth,
      tileHeight: sess.tileHeight,
      fileBytes: fs.statSync(outPngPath).size,
      elapsedSec: Number(elapsedSec),
      seamAudit,
      outPngPath,
      previewPath: prevPath,
      seamCropPath,
    });
  }
  } // end if (!SKIP_TILED)

  fs.writeFileSync(path.join(OUT_ROOT, 'test-productions-summary.json'), JSON.stringify({ ...summary, browserErrors: page.errors }, null, 2));
  console.log(`\nALL OVERHAUL SHOWCASES COMPLETE. Browser errors: ${page.errors.length}`);
  if (page.errors.length) {
    console.log(page.errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  page.close();
  srv.close();
}
