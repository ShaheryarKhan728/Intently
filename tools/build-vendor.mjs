// Builds vendor/three.js (the site's Three.js) and vendor/three-extra.js (Nook's add-ons).
// The add-ons import Three.js through the page's import map, so vendor/three.js must export every name they use:
// this script builds the add-ons first, reads what they import, and adds those names to the main bundle.
// Run: node tools/build-vendor.mjs
import { build } from "esbuild";
import { readFileSync } from "node:fs";
const common = { bundle: true, format: "esm", minify: true, legalComments: "eof" };
await build({
  ...common, entryPoints: ["tools/vendor-three-extra.js"], outfile: "vendor/three-extra.js",
  alias: { postprocessing: "./tools/pp-stub.js" },
  // the add-ons share the site's copy of Three.js: bare "three" stays an import, its examples are bundled
  plugins: [{ name: "three-external", setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: "three", external: true })); } }],
});
const extra = readFileSync("vendor/three-extra.js", "utf8");
const used = new Set();
for (const m of extra.matchAll(/import\s*\{([^}]*)\}\s*from\s*"three"/g)) for (const part of m[1].split(",")) used.add(part.trim().split(/\s+as\s+/)[0]);
used.delete("");
await build({
  ...common, outfile: "vendor/three.js",
  stdin: { contents: `export * from "./tools/vendor-three.js";\nexport { ${[...used].join(", ")} } from "three";`, resolveDir: ".", loader: "js" },
});
console.log(`three-extra uses ${used.size} names from three`);
