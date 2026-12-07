// Renders every set to a JPEG in public/backgrounds. The episode uses these
// images instead of drawing the sets live, which makes it render many times faster.
// Run `pnpm backgrounds` after changing anything in src/locations.

import { execSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const out = path.join(root, "public", "backgrounds");

const sets: [name: string, still: string, props: Record<string, unknown>][] = [
  ["classroom", "Location-Classroom", { registerOnDesk: true }],
  ["classroom-empty-desk", "Location-Classroom", { registerOnDesk: false }],
  ["corridor", "Location-Corridor", { doorOpen: false }],
  ["corridor-open", "Location-Corridor", { doorOpen: true }],
  ["restroom", "Location-Restroom", {}],
  ["booth1", "Location-Booth1", {}],
  ["booth2", "Location-Booth2", {}],
  ["booth3", "Location-Booth3", { doorOpen: false }],
  ["booth3-open", "Location-Booth3", { doorOpen: true }],
  ["teacher-toilet", "Location-TeacherToilet", { registerProgress: 0 }],
];

mkdirSync(out, { recursive: true });
// Props go through a file: quoting JSON on a command line differs between shells.
const propsFile = path.join(out, ".props.json");

for (const [name, still, props] of sets) {
  writeFileSync(propsFile, JSON.stringify(props));
  execSync(
    `pnpm exec remotion still ${still} "${path.join(out, `${name}.jpg`)}" --props="${propsFile}" --image-format=jpeg --jpeg-quality=92 --log=error`,
    { cwd: root, stdio: "inherit" },
  );
  console.log(`✓ ${name}`);
}

rmSync(propsFile);
