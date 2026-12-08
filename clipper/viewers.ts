import { run } from "./tools.ts";

// A clip a viewer made of the stream on Twitch; `at` is when they pressed
// the clip button.
export type ViewerClip = { id: string; title: string; at: number };
// A stretch of the stream viewers clipped, in the recording's wall clock.
export type ViewerMoment = { at: number; title: string };

// Where the moment is in the recording, counted back from the button press.
// Measured on live channels: the viewer's clip ended anywhere from 10 s
// before to 8 s after the press by the recording's clock (it runs a few
// seconds behind what viewers see), and what they liked is near its end.
const LEAD_MS = 8_000;
// Viewers who pressed the button this close together clipped the same moment.
const SAME_MOMENT_MS = 30_000;
// Older clips are of no use: the recording of their moment is long gone.
const KEEP_MS = 65 * 60_000;

// yt-dlp's clip list: one JSON object per line.
export function parseViewerClips(output: string): ViewerClip[] {
  const clips: ViewerClip[] = [];
  for (const line of output.split("\n")) {
    try {
      const { id, title, timestamp } = JSON.parse(line) as Record<string, unknown>;
      if (typeof id !== "string" || typeof timestamp !== "number") continue;
      // The title is whatever the viewer typed; it ends up in the log and the panel.
      const text = typeof title === "string" ? title.replace(/\s+/g, " ").trim().slice(0, 60) : "";
      clips.push({ id, title: text, at: timestamp * 1000 });
    } catch {
      // Not a clip line.
    }
  }
  return clips;
}

// The clips viewers made of a channel over the last day, most watched first.
// No Twitch key is needed: yt-dlp reads the same list as the channel's clips
// page. That is not an official interface, so it can break until yt-dlp is
// updated; the caller carries on without it. Twitch refreshes the list about
// every ten minutes, so a clip shows up that long after it was made at worst.
// A channel with thousands of clips a day isn't read to the end in time: then
// `partial` is set and the clips are those that did come, the fresh ones,
// which are last in the list, likely not among them.
export async function listViewerClips(ytDlp: string, login: string): Promise<{ clips: ViewerClip[]; partial: boolean }> {
  const { stdout, timedOut } = await run(
    ytDlp,
    ["--flat-playlist", "--no-warnings", "--print", "%(.{id,title,timestamp})j", `https://www.twitch.tv/${login}/clips?filter=clips&range=24hr`],
    { timeoutMs: 90_000, partialOnTimeout: true },
  );
  const clips = parseViewerClips(stdout.toString());
  if (timedOut && clips.length === 0) throw new Error("yt-dlp не ответил за 90 с и был остановлен");
  return { clips, partial: timedOut };
}

// Remembers which moments viewers clipped, so each is acted on once and they
// can be counted as votes for a clip of the same stretch.
export class ViewerClips {
  // Clip id → time of its moment.
  private moments = new Map<string, number>();

  // Takes the channel's whole clip list and returns the moments in it that
  // weren't known yet, oldest first.
  add(clips: ViewerClip[], now: number): ViewerMoment[] {
    const oldest = now - KEEP_MS;
    for (const [id, at] of this.moments) if (at < oldest) this.moments.delete(id);
    const fresh = clips
      .map((clip) => ({ ...clip, at: clip.at - LEAD_MS }))
      .filter((clip) => clip.at >= oldest && !this.moments.has(clip.id))
      .sort((a, b) => a.at - b.at);
    const found: ViewerMoment[] = [];
    for (const { id, at, title } of fresh) {
      this.moments.set(id, at);
      const last = found.at(-1);
      if (!last || at - last.at >= SAME_MOMENT_MS) found.push({ at, title });
    }
    return found;
  }

  // How many viewers clipped something between `from` and `to`.
  count(from: number, to: number) {
    let n = 0;
    for (const at of this.moments.values()) if (at >= from && at <= to) n++;
    return n;
  }
}
