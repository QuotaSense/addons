// Copies the shared glance renderer (quotasense/pwa/glance-web.js + glance.css) into panel/, so the Orca panel draws
// exactly what the PWA draws and there is one source of truth. Run before loading the folder in Orca and before tests.
import { copyFileSync, existsSync } from "node:fs";
const src = new URL("../../../quotasense/pwa/", import.meta.url), dst = new URL("../panel/", import.meta.url);
// Outside the monorepo (the public add-ons repo) the source is absent and the copy checked in to panel/ is used.
if (existsSync(new URL("glance-web.js", src))) for (const f of ["glance-web.js", "glance.css"]) copyFileSync(new URL(f, src), new URL(f, dst));
