// Cached native macOS Vision helpers (OCR readability + Face screening) with graceful non-macOS fallback.
// Zero third-party dependencies: compiles tiny Swift CLIs once into os.tmpdir().
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const OCR_SWIFT = `
import Foundation
import Vision
import CoreGraphics
import ImageIO

func run(_ path: String) -> [String: Any] {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        return ["file": path, "error": "cannot read", "boxes": []]
    }
    let W = Double(img.width), H = Double(img.height)
    var boxes: [[String: Any]] = []
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = false
    req.recognitionLanguages = ["zh-Hans", "en-US"]
    req.minimumTextHeight = 0.0
    let handler = VNImageRequestHandler(cgImage: img, options: [:])
    do { try handler.perform([req]) } catch { return ["file": path, "error": "\\(error)", "boxes": []] }
    for obs in req.results ?? [] {
        guard let cand = obs.topCandidates(1).first else { continue }
        let b = obs.boundingBox
        boxes.append([
            "x": b.minX * W, "y": (1 - b.maxY) * H,
            "w": b.width * W, "h": b.height * H,
            "conf": Double(cand.confidence), "text": cand.string
        ])
    }
    return ["file": path, "width": W, "height": H, "boxes": boxes]
}

for p in CommandLine.arguments.dropFirst() {
    let d = try! JSONSerialization.data(withJSONObject: run(p), options: [])
    print(String(data: d, encoding: .utf8)!)
}
`;

const FACE_SWIFT = `
import Foundation
import Vision
import CoreGraphics
import ImageIO

func run(_ path: String) -> [String: Any] {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        return ["file": path, "error": "cannot read", "faces": []]
    }
    let W = Double(img.width), H = Double(img.height)
    var faces: [[String: Any]] = []
    let req = VNDetectFaceRectanglesRequest()
    let handler = VNImageRequestHandler(cgImage: img, options: [:])
    do { try handler.perform([req]) } catch { return ["file": path, "error": "\\(error)", "faces": []] }
    for obs in req.results ?? [] {
        let b = obs.boundingBox
        faces.append([
            "x": b.minX * W, "y": (1 - b.maxY) * H,
            "w": b.width * W, "h": b.height * H,
            "areaRatio": b.width * b.height
        ])
    }
    return ["file": path, "width": W, "height": H, "faces": faces]
}

for p in CommandLine.arguments.dropFirst() {
    let d = try! JSONSerialization.data(withJSONObject: run(p), options: [])
    print(String(data: d, encoding: .utf8)!)
}
`;

async function ensureSwiftBin(name, source) {
  if (process.platform !== "darwin") return { ok: false, reason: `macOS Vision unavailable on ${process.platform}` };
  const binPath = join(tmpdir(), `oil-video-vision-${name}-v1`);
  if (existsSync(binPath)) return { ok: true, binPath };
  const srcPath = `${binPath}.swift`;
  try {
    await writeFile(srcPath, source, "utf8");
    execFileSync("swiftc", ["-O", srcPath, "-o", binPath], { stdio: "pipe" });
    return { ok: true, binPath };
  } catch (err) {
    return { ok: false, reason: `swiftc compile failed: ${err.message}` };
  }
}

export async function runVisionOcr(imagePaths) {
  const tool = await ensureSwiftBin("ocr", OCR_SWIFT);
  if (!tool.ok) return { supported: false, reason: tool.reason, results: [] };
  if (!imagePaths.length) return { supported: true, results: [] };
  const out = execFileSync(tool.binPath, imagePaths, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const results = out.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { supported: true, results };
}

export async function runVisionFaces(imagePaths) {
  const tool = await ensureSwiftBin("faces", FACE_SWIFT);
  if (!tool.ok) return { supported: false, reason: tool.reason, results: [] };
  if (!imagePaths.length) return { supported: true, results: [] };
  const out = execFileSync(tool.binPath, imagePaths, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const results = out.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { supported: true, results };
}
