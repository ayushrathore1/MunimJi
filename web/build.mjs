import { build } from "esbuild";
import { readFile, writeFile, rm, mkdir, copyFile } from "node:fs/promises";
await rm("build", { recursive: true, force: true });
const result = await build({
    entryPoints: ["src/main.jsx"],
    outdir: "build",
    entryNames: "app-[hash]",
    assetNames: "[name]-[hash]",
    bundle: true,
    minify: true,
    metafile: true,
    jsx: "automatic",
    target: "es2020",
    loader: { ".woff2": "file" },
    define: { "process.env.NODE_ENV": '"production"',
        __SUPABASE_URL__: JSON.stringify(process.env.MUNIMJI_SUPABASE_URL || ""),
        __SUPABASE_KEY__: JSON.stringify(/^sb_publishable_/.test(process.env.MUNIMJI_SUPABASE_KEY || "") ? process.env.MUNIMJI_SUPABASE_KEY : ""),
    },
});
const asset = (ext) =>
    Object.keys(result.metafile.outputs)
        .find((p) => p.endsWith(ext))
        .slice(6);
const html = await readFile("index.html", "utf8");
await writeFile(
    "build/index.html",
    html.replace("__JS__", asset(".js")).replace("__CSS__", asset(".css")),
);
const notices = await Promise.all(
    ["react", "react-dom", "lucide-react", "@fontsource-variable/dm-sans", "scheduler"].map(
        async (dep) => dep + "\n" + (await readFile("node_modules/" + dep + "/LICENSE", "utf8")),
    ),
);
const mit = await readFile("node_modules/@cloudrumbles/indic-transliterate/LICENSE", "utf8");
notices.push(
    "IndicXlit (ONNX port)\n" + mit,
    "IndicXlit\n" + mit.replace("2025 cloudrumbles", "2022 AI4Bhārat"),
    "ONNX Runtime Web\n" +
        mit.replace("2025 cloudrumbles", "Microsoft Corporation. All rights reserved."),
);

// Only copy the model data. The package's Node runtime is never used or served.
const pack = "build/spelling/";
await mkdir(pack);
await copyFile("src/spell-worker.js", pack + "worker.js");
const port = "@cloudrumbles/indic-transliterate";
for (const file of ["indicxlit_encoder.onnx", "indicxlit_decoder_v2.onnx", "vocab.json"])
    await copyFile("node_modules/" + port + "/models/" + file, pack + file);
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"])
    await copyFile("node_modules/onnxruntime-web/dist/" + file, pack + file);

// Repackage the official Hindi ZIP into the tar.gz layout expected by vosk-browser.
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { unzipSync } from "fflate";
import tar from "tar-stream";
const model = "vosk-model-small-hi-0.22";
const archive = process.env.VOSK_HI_ZIP
    ? await readFile(process.env.VOSK_HI_ZIP)
    : await fetch("https://alphacephei.com/vosk/models/" + model + ".zip").then(async (response) => {
          if (!response.ok) throw Error("Hindi pack unavailable: " + response.status);
          return Buffer.from(await response.arrayBuffer());
      });
if (
    createHash("sha256").update(archive).digest("hex") !==
    "7c50a10866889f0ac21d912c20537a055a597ed09fc1d3e5bcd798f9f0017e48"
)
    throw Error("Unexpected Hindi model archive");
await mkdir("build/voice");
// Use Emscripten's in-memory filesystem. IndexedDB is unavailable in some private
// contexts. Fail the build if the pinned worker's storage code ever changes.
const browser = await readFile("node_modules/vosk-browser/dist/vosk.js", "utf8");
const encoded = browser.match(/createBase64WorkerFactory\('([^']+)'/)[1];
const source = Buffer.from(encoded, "base64").toString();
const memory = source.replace("this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);", "");
if (source === memory) throw Error("Review Vosk worker storage");
// Emscripten needs dynamic code generation. Give only this isolated worker that
// permission on the private server. The page retains its stricter policy.
const factory = "createBase64WorkerFactory('" + encoded + "', null, false)";
if (!browser.includes(factory)) throw Error("Review Vosk worker format");

await writeFile(
    "build/voice/vosk.js",
    browser.replace(factory, 'function(options){return new Worker("./voice/recognizer.js?rev=2",options)}'),
);
const out = tar.pack();
const compressed = pipeline(
    out,
    createGzip({ level: 5 }),
    createWriteStream("build/voice/" + model + ".tar.gz"),
);
for (const [path, data] of Object.entries(unzipSync(archive))) {
    if (path.endsWith("/"))
        out.entry({ name: path.replace(model + "/", "model/"), type: "directory", mtime: new Date(0) });
    else out.entry({ name: path.replace(model + "/", "model/"), mtime: new Date(0) }, Buffer.from(data));
}
out.finalize();
await compressed;
// Stream the same tar to Vosk in resumable, independently verified 4 MiB parts.
const path = "build/voice/" + model + ".tar.gz";
const packed = await readFile(path);
const parts = [];
const step = 4 * 1024 * 1024;
for (let i = 0; i < packed.length; i += step) {
    const bytes = packed.subarray(i, i + step);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const file = "hi-" + hash.slice(0, 20) + ".bin";
    parts.push({file, size: bytes.length, hash});
    await writeFile("build/voice/" + file, bytes);
}
await rm(path);
const loader = await readFile("src/pack-worker.js", "utf8");
const hook = "let response=yield fetch(url)";
if (memory.split(hook).length !== 2) throw Error("Review Vosk download hook");
await writeFile("build/voice/recognizer.js",
    loader.replace("__PARTS__", JSON.stringify(parts)) + "\n" +
    memory.replace(hook, "let response=yield munimArchive()"));
notices.push(
    "Vosk Browser by Ciaran O'Reilly (modified to use a standalone worker and memory storage) and Vosk Hindi 0.22 by Alpha Cephei (repacked from ZIP)\n" +
        (await readFile("src/Apache-2.0.txt", "utf8")),
    "uuid\n" + (await readFile("node_modules/uuid/LICENSE.md", "utf8")),
);
// Separate, unmodified CLI distribution for on-demand local Hindi speech.
for (const ext of ["js", "wasm"])
    await copyFile("node_modules/espeak-ng/dist/espeak-ng." + ext, "build/voice/espeak-ng." + ext);
await copyFile("src/reply-worker.js", "build/voice/reply-v1.js");
notices.push(await readFile("src/voice-notices.txt", "utf8"));
notices.push("eSpeak NG standalone WASM CLI 1.0.2 by Ian Armour and eSpeak NG contributors. GPL-3.0-or-later. Source and build instructions: https://github.com/ianmarmour/espeak-ng.js and https://github.com/espeak-ng/espeak-ng . Worker source: /voice/reply-v1.js\n" + await readFile("node_modules/espeak-ng/LICENSE", "utf8"));
await writeFile("build/licenses.txt", notices.join("\n"));
await build({
    entryPoints: ["src/detector.js"],
    bundle: true,
    format: "esm",
    minify: true,
    external: ["../spelling/ort.wasm.min.mjs"],
    outfile: "build/voice/detector.js",
});
await copyFile("node_modules/@ricky0123/vad-web/dist/silero_vad_v5.onnx", "build/voice/silero.onnx");
await copyFile("src/capture-worklet.js", "build/voice/capture-worklet.js");
await copyFile("src/manifest.webmanifest", "build/manifest.webmanifest");
await copyFile("src/icon.svg", "build/icon.svg");
const shellAssets = ["./", "./index.html", `./${asset(".js")}`, `./${asset(".css")}`, "./manifest.webmanifest", "./icon.svg"];
for (const outPath of Object.keys(result.metafile.outputs)) {
    if (outPath.endsWith(".woff2")) shellAssets.push(`./${outPath.slice(6)}`);
}
const swTemplate = await readFile("src/sw.js", "utf8");
const voiceHashes = {};
for (const file of ["reply-v1.js", "espeak-ng.js", "recognizer.js", "vosk.js", "capture-worklet.js", "detector.js"]) {
    const path = "/voice/" + file;
    voiceHashes[path] = createHash("sha256").update(await readFile("build" + path)).digest("hex");
}
await writeFile("build/sw.js", swTemplate
    .replace("__SHELL_ASSETS__", JSON.stringify(shellAssets))
    .replace("__VOICE_HASHES__", JSON.stringify(voiceHashes))
    .replace("__REV__", asset(".js")));
