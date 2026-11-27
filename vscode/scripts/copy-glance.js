// Copies the shared glance renderer (quotasense/pwa/glance-web.js + glance.css) into media/, so the webview draws
// exactly what the PWA draws and there is one source of truth. Runs before tests and packaging.
const fs = require("fs"), path = require("path");
const src = path.join(__dirname, "..", "..", "..", "quotasense", "pwa"), dst = path.join(__dirname, "..", "media");
// Outside the monorepo (the public add-ons repo) the source is absent and the copy checked in to media/ is used.
if (fs.existsSync(path.join(src, "glance-web.js"))) for (const f of ["glance-web.js", "glance.css"]) fs.copyFileSync(path.join(src, f), path.join(dst, f));
