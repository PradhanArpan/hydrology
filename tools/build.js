const fs = require("fs");
const esbuild = require("esbuild");
try {
  esbuild.buildSync({
    entryPoints: ["src/app.jsx"],
    bundle: true,
    minify: true,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    outfile: "assets/app.js",
    logLevel: "warning"
  });
  const ver = Date.now().toString(36);
  let html = fs.readFileSync("index.html", "utf8");
  html = html
    .replace(/(href="assets\/style\.css)(?:\?v=[^"]*)?(")/, `$1?v=${ver}$2`)
    .replace(/(href="assets\/fieldbook\.css)(?:\?v=[^"]*)?(")/, `$1?v=${ver}$2`)
    .replace(/(src="assets\/app\.js)(?:\?v=[^"]*)?(")/, `$1?v=${ver}$2`);
  fs.writeFileSync("index.html", html, "utf8");
  console.log("Build successful: assets/app.js updated (v=" + ver + ")");
} catch (err) {
  console.error("Build failed:", err);
  process.exit(1);
}
