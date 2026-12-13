#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PNG } from "pngjs";
import ts from "typescript";
import { chromium } from "playwright";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, ".test-media");

function findChromePath() {
  const winPaths = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
  ];
  for (const p of winPaths) {
    if (p && fs.existsSync(p)) return p;
  }
  return chromium.executablePath();
}

function hasFfmpeg() {
  const res = spawnSync("ffmpeg", ["-version"], { encoding: "utf8", shell: true });
  return res.status === 0;
}

/**
 * Minimal uncompressed-code LZW GIF89a encoder to produce a ~5 MB valid multi-frame animated GIF.
 */
function generateAnimatedGif(outPath, targetBytes = 5.1 * 1024 * 1024) {
  const width = 640;
  const height = 360;
  const parts = [];
  const push = (arr) => parts.push(Buffer.from(arr));

  // Header + Logical Screen Descriptor (Global Color Table: 256 colors, 8 bits/color)
  push(Buffer.from("GIF89a", "ascii"));
  const lsd = Buffer.alloc(7);
  lsd.writeUInt16LE(width, 0);
  lsd.writeUInt16LE(height, 2);
  lsd[4] = 0b11110111; // GCT flag=1, color res=7, sort=0, size=7 (256 entries)
  lsd[5] = 0;
  lsd[6] = 0;
  push(lsd);

  // 256-entry RGB Global Color Table
  const gct = Buffer.alloc(256 * 3);
  for (let i = 0; i < 256; i++) {
    gct[i * 3] = (i * 37) & 255;
    gct[i * 3 + 1] = (i * 73) & 255;
    gct[i * 3 + 2] = (i * 151) & 255;
  }
  push(gct);

  // Netscape 2.0 looping application extension
  push([0x21, 0xff, 0x0b]);
  push(Buffer.from("NETSCAPE2.0", "ascii"));
  push([0x03, 0x01, 0x00, 0x00, 0x00]);

  // Write LZW image frames using 8-bit minCodeSize (clear code = 256, EOI = 257, raw 9-bit codes emit 1 byte per pixel + clear codes every 126 codes so LZW never compresses down below ~260 KB/frame)
  const totalPixels = width * height;
  const encodeUncompressedLzwFrame = (frameIdx) => {
    const out = [];
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04, 0x05, 0x00, 0x00, 0x00);
    // Image Descriptor
    const desc = Buffer.alloc(10);
    desc[0] = 0x2c;
    desc.writeUInt16LE(0, 1);
    desc.writeUInt16LE(0, 3);
    desc.writeUInt16LE(width, 5);
    desc.writeUInt16LE(height, 7);
    desc[9] = 0x00;
    out.push(...desc);
    // LZW min code size = 8
    out.push(0x08);

    // Pack 9-bit codes cleanly; emit Clear (256) every 120 pixels to keep dictionary reset and data high-entropy
    const bits = [];
    let curByte = 0;
    let curBit = 0;
    const writeCode9 = (code) => {
      for (let b = 0; b < 9; b++) {
        curByte |= ((code >> b) & 1) << curBit;
        curBit++;
        if (curBit === 8) {
          bits.push(curByte);
          curByte = 0;
          curBit = 0;
        }
      }
    };

    writeCode9(256);
    let sinceClear = 0;
    let seed = (frameIdx + 1) * 1664525;
    for (let i = 0; i < totalPixels; i++) {
      if (sinceClear >= 120) {
        writeCode9(256);
        sinceClear = 0;
      }
      seed = (seed * 1664525 + 1013904223) >>> 0;
      writeCode9((seed >>> 24) & 0xff);
      sinceClear++;
    }
    writeCode9(257);
    if (curBit > 0) bits.push(curByte);

    const sub = [];
    for (let off = 0; off < bits.length; off += 255) {
      const slice = bits.slice(off, off + 255);
      sub.push(slice.length, ...slice);
    }
    sub.push(0x00);
    return Buffer.from([...out, ...sub]);
  };

  let totalBytes = parts.reduce((s, p) => s + p.length, 0);
  let frame = 0;
  while (totalBytes < targetBytes) {
    const fbuf = encodeUncompressedLzwFrame(frame++);
    parts.push(fbuf);
    totalBytes += fbuf.length;
  }
  push([0x3b]); // GIF Trailer

  fs.writeFileSync(outPath, Buffer.concat(parts));
  return { frames: frame, bytes: fs.statSync(outPath).size };
}

function generateHighDetailPng(outPath, width, height) {
  const png = new PNG({ width, height, colorType: 2, filterType: 0 });
  const data = png.data;
  // Deterministic high-detail gradient + checkerboard + noise blocks
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    const ny = (y * 255) / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x * 4;
      const nx = (x * 255) / Math.max(1, width - 1);
      const checker = (((x >> 5) + (y >> 5)) & 1) ? 28 : 0;
      const hash = ((x * 73856093) ^ (y * 19349663)) & 31;
      data[idx] = Math.min(255, (nx | 0) + checker + hash);
      data[idx + 1] = Math.min(255, (ny | 0) + hash);
      data[idx + 2] = Math.min(255, ((nx ^ ny) & 127) + 80 + hash);
      data[idx + 3] = 255;
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
  return fs.statSync(outPath).size;
}

async function generateBrowserMedia(chromePath) {
  const rawTs = fs
    .readFileSync(path.join(ROOT, "src", "lib", "export", "mp4Muxer.ts"), "utf8")
    .replace(/\bexport\s+/g, "");
  const muxerSrc = ts.transpileModule(rawTs, {
    compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2020, removeComments: true },
  }).outputText;

  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<!doctype html><html><body></body></html>");
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;

  const browser = await chromium.launch({
    headless: true,
    executablePath: chromePath,
    args: ["--no-sandbox", "--enable-webgl"],
  });

  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.addScriptTag({ content: `${muxerSrc}\nwindow.__muxMp4 = muxH264ToMp4;` });

    // 1. 24 MP JPEG (6000x4000) via browser canvas JPEG encoder
    console.log("[media] Generating 24 MP JPEG (6000x4000)...");
    const jpegBase64 = await page.evaluate(async () => {
      const c = new OffscreenCanvas(6000, 4000);
      const ctx = c.getContext("2d");
      for (let y = 0; y < 4000; y += 80) {
        for (let x = 0; x < 6000; x += 80) {
          ctx.fillStyle = `rgb(${(x * 7) % 255},${(y * 11) % 255},${((x + y) * 5) % 255})`;
          ctx.fillRect(x, y, 80, 80);
        }
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 180px sans-serif";
      ctx.fillText("LEDVIEW 24MP", 400, 2000);
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.94 });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) {
        bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    });
    fs.writeFileSync(path.join(OUT_DIR, "image-24mp.jpg"), Buffer.from(jpegBase64, "base64"));

    // 2. WebCodecs H.264 MP4s
    const encodeMp4 = async (filename, width, height, fps, bitrate, frames) => {
      console.log(`[media] Encoding ${filename} (${width}x${height} @ ${fps}fps, ${(bitrate / 1e6).toFixed(0)} Mbps, ${frames} frames)...`);
      const b64 = await page.evaluate(
        async ({ width, height, fps, bitrate, frames }) => {
          const samples = [];
          let avcC = null;
          const codec = width >= 3840 ? "avc1.640033" : "avc1.4d002a";
          const encoder = new VideoEncoder({
            output: (chunk, meta) => {
              if (!avcC && meta?.decoderConfig?.description) {
                avcC = new Uint8Array(meta.decoderConfig.description);
              }
              const data = new Uint8Array(chunk.byteLength);
              chunk.copyTo(data);
              samples.push({
                data,
                durationUs: chunk.duration ?? Math.round(1_000_000 / fps),
                isKey: chunk.type === "key",
              });
            },
            error: (e) => {
              throw e;
            },
          });
          encoder.configure({
            codec,
            width,
            height,
            bitrate,
            framerate: fps,
            avc: { format: "avc" },
          });

          const c = new OffscreenCanvas(width, height);
          const ctx = c.getContext("2d");
          const frameDurUs = Math.round(1_000_000 / fps);

          for (let f = 0; f < frames; f++) {
            // Moving high-detail blocks so encoder works at realistic bitrate
            ctx.fillStyle = `rgb(${(f * 13) % 80}, ${(f * 23) % 80}, 32)`;
            ctx.fillRect(0, 0, width, height);
            for (let k = 0; k < 24; k++) {
              const bx = ((k * 317 + f * 47) % (width - 180));
              const by = ((k * 193 + f * 31) % (height - 180));
              ctx.fillStyle = `rgb(${(k * 53 + f * 11) % 255}, ${(k * 97 + f * 7) % 255}, ${(k * 29) % 255})`;
              ctx.fillRect(bx, by, 180, 180);
            }
            ctx.fillStyle = "#ffffff";
            ctx.font = `bold ${Math.round(height * 0.08)}px sans-serif`;
            ctx.fillText(`FRAME ${f + 1}/${frames}`, Math.round(width * 0.06), Math.round(height * 0.52));

            const vf = new VideoFrame(c, { timestamp: f * frameDurUs, duration: frameDurUs });
            encoder.encode(vf, { keyFrame: f % fps === 0 });
            vf.close();
          }
          await encoder.flush();
          encoder.close();

          const mp4Bytes = window.__muxMp4({
            width,
            height,
            fps,
            avcC: avcC || new Uint8Array([1, 0x4d, 0x40, 0x2a, 0xff, 0xe1, 0, 0, 1, 0, 0]),
            samples,
          });
          let bin = "";
          for (let i = 0; i < mp4Bytes.length; i += 0x8000) {
            bin += String.fromCharCode(...mp4Bytes.subarray(i, i + 0x8000));
          }
          return btoa(bin);
        },
        { width, height, fps, bitrate, frames }
      );
      fs.writeFileSync(path.join(OUT_DIR, filename), Buffer.from(b64, "base64"));
    };

    await encodeMp4("4k-60fps-50mbps.mp4", 3840, 2160, 60, 50_000_000, 120);
    await encodeMp4("1080p-30fps-20mbps.mp4", 1920, 1080, 30, 20_000_000, 90);
    await encodeMp4("1080p-vertical-10s.mp4", 1080, 1920, 30, 12_000_000, 300);
  } finally {
    await browser.close().catch(() => {});
    srv.close();
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const ffmpegAvailable = hasFfmpeg();
  if (!ffmpegAvailable) {
    console.log("ffmpeg is missing on PATH; generating realistic H.264 MP4 files with WebCodecs in headless Chromium.");
  }

  const chromePath = findChromePath();
  await generateBrowserMedia(chromePath);

  console.log("[media] Generating 50 MP PNG (8000x6250)...");
  generateHighDetailPng(path.join(OUT_DIR, "image-50mp.png"), 8000, 6250);

  console.log("[media] Generating 12000x3000 banner PNG...");
  generateHighDetailPng(path.join(OUT_DIR, "banner-12000x3000.png"), 12000, 3000);

  console.log("[media] Generating ~5 MB animated GIF...");
  generateAnimatedGif(path.join(OUT_DIR, "animated-5mb.gif"));

  console.log("\n=== Generated .test-media/ summary ===");
  for (const f of fs.readdirSync(OUT_DIR).sort()) {
    const sz = fs.statSync(path.join(OUT_DIR, f)).size;
    console.log(`  ${f.padEnd(28)} ${(sz / (1024 * 1024)).toFixed(2)} MB (${sz} bytes)`);
  }
}

main().catch((err) => {
  console.error("make-test-media failed:", err);
  process.exit(1);
});
