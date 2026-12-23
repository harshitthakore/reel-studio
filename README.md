# Reel Studio

Turn an idea into a vertical 9:16 reel on your own PC, using a local [Ollama](https://ollama.com) model.

**Idea → style skill → script (Ollama) → voiceover → captions → render (ffmpeg) → MP4 + post caption**

## Features

- Script written by a local model, guided by editable "skills" (`SKILL.md` files)
- Offline voiceover with the voices built into Windows
- Word-timed captions: headline style or big karaoke capitals
- Backgrounds from your own files, Pixabay stock video, AI 3D cartoon images or generated gradients
- Optional background music, lowered under the voice
- Web page at `localhost`, no `npm install`, no third-party packages

## Requirements

| Tool | Install |
|---|---|
| Windows 10 or 11 | Needed for the built-in voices |
| [Node.js](https://nodejs.org) 22 or newer | `winget install OpenJS.NodeJS` |
| [ffmpeg](https://ffmpeg.org) on PATH | `winget install Gyan.FFmpeg` |
| [Ollama](https://ollama.com) with a model | `winget install Ollama.Ollama`, then `ollama pull qwen2.5:3b` |

## Run

Double-click `start.bat`, or:

```powershell
node server.mjs
```

Open http://localhost:8787, type an idea and press **Generate reel**. On a laptop CPU the script alone takes a few minutes.

## API keys (optional)

The app works without any key. To use stock video or AI images, copy the example file and fill it in:

```powershell
Copy-Item .env.example .env
```

| Variable | For | Where to get it |
|---|---|---|
| `PIXABAY_API_KEY` | Stock video backgrounds | [pixabay.com/api/docs](https://pixabay.com/api/docs/) |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | AI cartoon images (free daily allowance) | Cloudflare dashboard → Workers AI → Use REST API |

Restart the app after saving. `.env` is listed in `.gitignore`: never commit it or put a key in the source code.

With Pixabay, search words from your script are sent to Pixabay. With AI images, image descriptions are sent to Cloudflare. The AI image option is covered by tests with a fake server, but has not yet been run against the real service.

## Your own footage and music

- `media/`: images or videos, used in file-name order (`1.png`, `2.png`, …)
- `music/`: royalty-free audio

## Skills

| Skill | Applies |
|---|---|
| Hook writing, Retention pacing | Every reel |
| Educational tips, Storytelling, Product promo, Motivational, Myth vs fact | One per reel, chosen by you or automatically |

Add your own as `skills/my-style/SKILL.md`:

```markdown
---
name: Recipe reel
description: Quick cooking recipes
type: style
---
- Scene 1 shows the finished dish. Each body scene is one step.
```

`type: style` appears in the drop-down; `type: core` applies to every reel. Keep it short, because small models ignore long instructions.

## Output

`output/<id>/` holds `reel.mp4`, `script.json` and `post.txt` (caption, hashtags, stock credits).

## Project layout

| Path | Contents |
|---|---|
| `server.mjs` | Local web server and job queue |
| `lib/` | Pipeline: model, skills, voice, captions, visuals, rendering |
| `public/index.html` | Web page |
| `skills/` | Writing skills |
| `test/` | Tests |
| [`RESEARCH.md`](RESEARCH.md) | Free skills, MCP servers and upgrade options |

## Test

```powershell
node --test
```

## Limits

- Check each script before posting. Small models get facts wrong.
- Pictures move by slow zoom; characters are not animated.
- English only unless you install other Windows voices and change the prompt.
- One reel renders at a time. The job list is cleared on restart; files stay.
