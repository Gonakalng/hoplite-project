import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { writeFileAtomic } from "./config.ts";

export type ClipRecord = {
  id: string;
  // File name inside the clips folder.
  file: string;
  channel: string;
  url: string;
  at: string;
  reason: string;
  title: string | null;
  durationSeconds: number;
  layout: "split" | "face" | "blur" | "image" | "fidget";
  // How good the moment is, 0-10, and why.
  score?: number;
  why?: string[];
  // How many viewer clips of the moment the score includes.
  viewers?: number;
  // Waiting to be compared with the other moments of its round.
  candidate?: boolean;
  youtubeId?: string;
  // Error of the last YouTube upload.
  publishError?: string;
  tiktokId?: string;
  tiktokError?: string;
  // Automatic uploads still queued or running; set again at the next start
  // if the program closed before they finished.
  pending?: ("youtube" | "tiktok")[];
};

// The list of made clips, kept in clips.json next to the videos.
export class ClipStore {
  clips: ClipRecord[] = [];
  private file: string;
  dir: string;

  constructor(dir: string) {
    this.dir = dir;
    this.file = path.join(dir, "clips.json");
    if (existsSync(this.file)) {
      try {
        const saved = JSON.parse(readFileSync(this.file, "utf8")) as ClipRecord[];
        this.clips = saved.filter((c) => existsSync(path.join(dir, c.file)));
        // A round cut short by closing the program: keep what was waiting.
        for (const c of this.clips) delete c.candidate;
      } catch {
        this.clips = [];
      }
    }
  }

  private save() {
    writeFileAtomic(this.file, JSON.stringify(this.clips, null, 2));
  }

  add(clip: ClipRecord) {
    this.clips.unshift(clip);
    this.save();
  }

  get(id: string) {
    return this.clips.find((c) => c.id === id);
  }

  update(id: string, patch: Partial<ClipRecord>) {
    const clip = this.get(id);
    if (!clip) return;
    Object.assign(clip, patch);
    this.save();
  }

  remove(id: string) {
    const clip = this.get(id);
    if (!clip) return false;
    rmSync(path.join(this.dir, clip.file), { force: true });
    this.clips = this.clips.filter((c) => c.id !== id);
    this.save();
    return true;
  }
}
