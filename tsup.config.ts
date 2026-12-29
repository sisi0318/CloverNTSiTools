import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { defineConfig } from "tsup";

const { name } = JSON.parse(readFileSync("clover.json", "utf8")) as {
    name: string;
};
const outDir = `dist/${name}`;

const runtimeExternals: (string | RegExp)[] = [
    "electron",
    "@clovernt/sdk",
    /^@clovernt\/sdk\//,
    /^clover:/,
];

mkdirSync(outDir, { recursive: true });
for (const stale of ["main.js", "preload.js", "renderer.js", "chunks", "clover.json", "silk.wasm", "assets"]) {
    rmSync(`${outDir}/${stale}`, { recursive: true, force: true });
}

export default defineConfig([
    {
        entry: { main: "src/main.ts" },
        format: ["esm"],
        platform: "node",
        target: "node22",
        external: runtimeExternals,
        noExternal: ["silk-wasm"],
        outDir,
        outExtension: () => ({ js: ".js" }),
        onSuccess: () => {
            mkdirSync(outDir, { recursive: true });
            cpSync("clover.json", `${outDir}/clover.json`);
            cpSync("node_modules/silk-wasm/lib/silk.wasm", `${outDir}/silk.wasm`);
            return Promise.resolve();
        },
    },
    {
        entry: { renderer: "src/renderer.ts" },
        format: ["esm"],
        platform: "browser",
        target: "es2022",
        minify: true,
        splitting: true,
        esbuildOptions(options) {
            options.chunkNames = "chunks/[name]-[hash]";
        },
        external: runtimeExternals,
        noExternal: [
            "@esotericsoftware/spine-webgl",
            "@esotericsoftware/spine-core",
            /^@esotericsoftware\//,
        ],
        outDir,
        outExtension: () => ({ js: ".js" }),
    },
]);
