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
    define: { "process.env.NODE_ENV": '"production"' },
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
await writeFile("build/licenses.txt", notices.join("\n"));

// Only copy the model data. The package's Node runtime is never used or served.
const pack = "build/spelling/";
await mkdir(pack);
await copyFile("src/spell-worker.js", pack + "worker.js");
const port = "@cloudrumbles/indic-transliterate";
for (const file of ["indicxlit_encoder.onnx", "indicxlit_decoder_v2.onnx", "vocab.json"])
    await copyFile("node_modules/" + port + "/models/" + file, pack + file);
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"])
    await copyFile("node_modules/onnxruntime-web/dist/" + file, pack + file);
