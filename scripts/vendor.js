// Rebuilds the two libraries in vendor/ from the exact versions in package.json:   npm run vendor
// three.js no longer publishes a small build, so we bundle only the parts this page uses. The result is committed,
// which means the website itself needs no build step and loads nothing from other servers.
import { copyFile, readFile, readdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";

// Every name imported from vendor/three.js anywhere in js/.
const names = new Set();
for (const file of await readdir("js", { recursive: true })) {
  if (!file.endsWith(".js")) continue;
  const code = await readFile(`js/${file}`, "utf8");
  for (const [, list] of code.matchAll(/import \{([^}]+)\} from "[./]+vendor\/three\.js"/g)) {
    for (const name of list.split(",")) if (name.trim()) names.add(name.trim());
  }
}

const { version } = JSON.parse(await readFile("node_modules/three/package.json", "utf8"));
await build({
  stdin: { contents: `export { ${[...names].sort().join(", ")} } from "three";`, resolveDir: "." },
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "none",
  banner: { js: `/* three.js ${version}, MIT licence, copyright three.js authors, https://threejs.org. Built by scripts/vendor.js */` },
  outfile: "vendor/three.js",
});
await writeFile("vendor/three.d.ts", '// Types for the bundled library.\nexport * from "three";\n');

const fonts = "node_modules/@fontsource-variable/outfit";
await copyFile(`${fonts}/files/outfit-latin-wght-normal.woff2`, "vendor/outfit-latin.woff2");
await copyFile(`${fonts}/files/outfit-latin-ext-wght-normal.woff2`, "vendor/outfit-latin-ext.woff2");
await copyFile(`${fonts}/LICENSE`, "vendor/outfit-LICENSE.txt");
await copyFile("node_modules/three/LICENSE", "vendor/three-LICENSE.txt");
console.log(`vendor/ rebuilt: three.js ${version} with ${names.size} parts, and the Outfit font`);
