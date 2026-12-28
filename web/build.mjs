import { build } from "esbuild";
import { readFile, writeFile, rm } from "node:fs/promises";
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
await writeFile("build/licenses.txt", notices.join("\n"));
