import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam, Tool } from "@anthropic-ai/sdk/resources/messages.mjs";

export type LlmChoice = "anthropic" | "openai" | "none";

function pickProvider(): LlmChoice {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  return "none";
}

export async function callAnthropicJSON(
  system: string,
  user: string,
  tools?: Tool[],
  toolChoice?: { type: "tool"; name: string },
): Promise<any> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  const messages: MessageParam[] = [{ role: "user", content: user }];
  const resp = await client.messages.create({
    model: process.env.VIBING_ANTHROPIC_MODEL || "claude-3-5-sonnet-latest",
    max_tokens: 2000,
    system,
    messages,
    tools,
    tool_choice: toolChoice,
  });
  // Prefer tool outputs if present
  for (const c of resp.content) {
    if ((c as any).type === "tool_use") {
      const tu = c as any;
      return tu.input;
    }
  }
  // Fallback: try to parse JSON from text
  const text = resp.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
  try {
    return JSON.parse(text);
  } catch {
    return { text };
  }
}

export function getProvider(): LlmChoice {
  return pickProvider();
}

