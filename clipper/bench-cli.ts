// `pnpm clipper:bench`: measures this computer without starting the clipper.
// With --ai the language model is measured even when it is off in the
// settings and has to be downloaded first.
import path from "node:path";
import { benchSummary, keepRecordingRate, loadBench, runBench, saveBench } from "./bench.ts";
import { stopBuiltin } from "./builtin-llm.ts";
import { loadConfig, root } from "./config.ts";
import { ensureTools } from "./tools.ts";

const config = loadConfig();
const workDir = path.resolve(root, config.workDir);
const tools = await ensureTools();
console.log("Замеряю компьютер. Это занимает несколько минут; в первый раз скачиваются модели распознавания речи.");
// No channel is recorded here, so the disk number the panel measured earlier stays.
const bench = keepRecordingRate(
  await runBench({
    ffmpeg: tools.ffmpeg,
    config,
    workDir,
    log: (msg) => console.log(msg),
    forceAi: process.argv.includes("--ai"),
  }),
  loadBench(workDir),
);
saveBench(workDir, bench);
console.log("");
for (const line of benchSummary(bench)) console.log(line);
// The model server would keep the program open for its idle minutes.
stopBuiltin();
