# Remotion + ElevenLabs

Videos written in React with [Remotion](https://www.remotion.dev), narrated by [ElevenLabs](https://elevenlabs.io) text-to-speech. Scene lengths and word-by-word captions are derived from the generated audio.

## Setup

```console
pnpm i
cp .env.example .env   # then add your ELEVENLABS_API_KEY
```

## Workflow

1. Write the narration in `src/voiceover/script.ts` (one entry per scene).
2. Generate the audio:

   ```console
   pnpm voiceover
   ```

   Only scenes whose text or voice changed are sent to ElevenLabs. Pass `--force` to regenerate everything.

3. Preview in Remotion Studio, or render:

   ```console
   pnpm dev
   pnpm render   # writes out/main.mp4
   ```

Scenes without up-to-date audio still preview: they are silent, show their text as a static subtitle, and get an estimated length.

## Without an API key: the ElevenLabs MCP server

`.mcp.json` registers ElevenLabs' hosted MCP server (`https://api.elevenlabs.io/v1/mcp`) for Claude Code, so the assistant can generate speech for you while working in this repository. It asks you to approve the server and sign in with your ElevenLabs account through OAuth the first time; no API key is involved. In other MCP clients, add the same URL as a custom connector.

Audio made this way comes back as a temporary download link. Attach it to a scene with:

```console
pnpm voiceover --import intro=<file path or URL>
```

The scene is then sized to that audio. Imported audio has no word timings, so its narration is shown as a static subtitle instead of word-by-word captions.

## How it fits together

- `scripts/generate-voiceover.ts` calls ElevenLabs' text-to-speech endpoint with timestamps and writes one MP3 per scene plus `manifest.json` (duration and per-word timings) to `public/voiceover/`. Commit that folder to render without spending credits again.
- `src/Root.tsx` reads the manifest in `calculateMetadata` and sizes every scene, and the whole composition, to its audio.
- `src/Main.tsx` plays each scene's audio and animation; `src/Captions.tsx` highlights words as they are spoken.

The voice and model are set in `src/voiceover/script.ts` and can be overridden with `ELEVENLABS_VOICE_ID` and `ELEVENLABS_MODEL_ID`. The API key is only read by the Node script and never ends up in the video bundle.

## License

Remotion requires a company license for some entities. [Read the terms here](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).
