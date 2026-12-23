# Free skills, MCP servers and tools for idea → reel

Checked on 23 December 2026. **Checked** = I read the project or provider page. **Search only** = from web search summaries; open the page before relying on it.

## Short answer

- A 3B local model cannot reliably drive MCP tools on its own. So Reel Studio calls ffmpeg and the voice engine directly from code, and uses the model only for writing. MCP servers are useful when a stronger agent (Claude Code, Claude Desktop) does the driving.
- Skills work well with a local model because they are just instructions. Keep them short.
- An older laptop (dual-core CPU, no modern GPU) is too weak for local AI video or practical local image generation. Use stock footage, your own clips or drawn backgrounds.

## Building blocks

| Need | Free option | Notes | Status |
|---|---|---|---|
| Script | [Ollama](https://ollama.com) | Local, in use | Checked on this PC |
| Voice | Windows built-in voices | Offline, nothing to install, sounds robotic. In use | Checked on this PC |
| Voice (better) | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | Apache 2.0, runs on CPU. Best upgrade | Search only |
| Voice (lightest) | [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | GPL-3.0; each voice has its own licence. The old `rhasspy/piper` is archived | Search only |
| Voice (cloud) | edge-tts | Sends your text to Microsoft; commercial rights unclear | Search only |
| Stock video | [Pixabay API](https://pixabay.com/api/docs/) | Free key, 100 requests/60 s, cache 24 h, show the source. In use (optional) | Checked |
| Stock video | [Pexels API](https://www.pexels.com/api/) | **New API keys are paused.** Only useful if you already have one | Checked |
| AI images | [Pollinations](https://github.com/pollinations/pollinations) | Now "pay as you go" with a key; I found no stated free tier | Checked |
| AI images (free) | [Cloudflare Workers AI, FLUX.1 schnell](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/) | 10,000 neurons free per day, very roughly 170 images or more. In use (optional) | Docs checked; not yet run with a real key |
| Captions | ASS + ffmpeg | Word timing comes from the voice engine, so no Whisper needed. In use | Checked on this PC |
| Music | Your own royalty-free files in `music/` | None bundled | — |

## Skills

In this app (`reel-studio/skills/`): hook writing, retention pacing (always on), and educational tips, storytelling, product promo, motivational, myth vs fact (pick one, or Auto).

Public Agent Skills worth borrowing from. These are written for Claude Code or similar agents and are long, so trim them before using with a small model. All search only:

| Repo | What it gives |
|---|---|
| [social-media-skills/remotion-shorts-skill](https://github.com/social-media-skills/remotion-shorts-skill) | Kinetic-text shorts from a JSON script (MIT) |
| [haidrrrry/claude-remotion-skill](https://github.com/haidrrrry/claude-remotion-skill) | Motion graphics and word-synced captions (MIT) |
| [Melvynx/video-agent-skill](https://github.com/Melvynx/video-agent-skill) | Markdown-only scripting and editing skills |
| [boring-marketing-com/ai-short-form-video-skill](https://github.com/boring-marketing-com/ai-short-form-video-skill) | End-to-end playbook; may assume paid services |
| [zhuyansen/awesome-claude-video-skills](https://github.com/zhuyansen/awesome-claude-video-skills) | Index of many video skills |

[Remotion](https://www.remotion.dev/docs/license) is free for individuals and companies of up to three people (search only). Its licence is changing in version 5.0.

## MCP servers

| Server | What it does | Fit for this PC | Status |
|---|---|---|---|
| [gyoridavid/short-video-maker](https://github.com/gyoridavid/short-video-maker) | Text → short with Kokoro, Whisper, Pexels, Remotion (MIT) | **Poor:** archived 1 Dec 2026, needs a Pexels key, npm route does not support Windows | Checked |
| [StephanFWard/VideoForge](https://github.com/StephanFWard/VideoForge) | ComfyUI visuals, Kokoro MCP, ffmpeg | Needs a capable GPU for visuals | Search only |
| [open-daemon/opendaemon-comfyui-mcp](https://github.com/open-daemon/opendaemon-comfyui-mcp) | Drive local ComfyUI, edit and export | Needs a capable GPU | Search only |
| [stephengpope/remotion-media-mcp](https://github.com/stephengpope/remotion-media-mcp) | Images, video, music, speech for Remotion | Check whether its backends cost money | Search only |
| ffmpeg MCP servers (several community projects) | Editing by natural language | Works on CPU; review the code before running it | Search only |

I found no Pixabay MCP server.

## Ready-made alternative

[MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) (MIT, checked) does topic → short and lists Ollama support. Try it if you want more features and don't mind a heavier Python setup.

## Suggested next upgrades

1. A free Pixabay key: real footage instead of gradients.
2. Kokoro voice: the biggest quality gain.
3. A larger model such as a 7B, if the wait is acceptable: better scripts, much slower on this CPU.
