export const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';

// CPU-only machines are slow, so there is no overall time limit, only a limit on silence.
const IDLE_MS = 290_000;

export async function listModels() {
  const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
  return (await res.json()).models.map((m) => m.name);
}

/** Join the text of Ollama's newline-delimited JSON stream. */
export async function readStream(body, onText = () => {}) {
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const data = JSON.parse(line);
      if (data.error) throw new Error(`Ollama error: ${data.error}`);
      text += data.message?.content ?? '';
      onText(text);
    }
  }
  return text;
}

async function chat(payload, onText) {
  const controller = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new Error('Ollama stopped responding. Try a smaller model.')), IDLE_MS);
  };
  alive();
  try {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, stream: true }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return await readStream(res.body, (text) => {
      alive();
      onText?.(text);
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Ask the model for JSON that matches `schema` (Ollama structured outputs). */
export async function chatJSON({ model, system, user, schema, temperature = 0.7, onText }) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await chat(
      {
        model,
        format: schema,
        keep_alive: '10m',
        options: { temperature, num_ctx: 4096, num_predict: 1500 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      },
      onText,
    );
    try {
      return JSON.parse(text);
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`The model did not return valid JSON: ${lastError.message}`);
}
