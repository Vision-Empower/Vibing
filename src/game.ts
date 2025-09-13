import { customAlphabet } from "nanoid";
import { z } from "zod";
import { callAnthropicJSON, getProvider } from "./providers/llm.js";

const nanoid = customAlphabet("1234567890abcdefghijklmnopqrstuvwxyz", 12);

export type Theme = "refactor" | "algorithm" | "review";

export interface Quest {
  title: string;
  goal: string;
  submit_format: string;
  rubric: { criterion: string; weight: number; description?: string }[];
  move_limit: number;
  difficulty: number; // 1-5
}

export interface GameSession {
  id: string;
  quest: Quest;
  acts: { message: string; timestamp: number }[];
  done: boolean;
  score?: number;
  badges?: string[];
  summary?: string;
}

export const sessionStore = new Map<string, GameSession>();

function defaultQuest(theme: Theme, difficulty = 2): Quest {
  if (theme === "algorithm") {
    return {
      title: "实现一个小算法（两数之和变体）",
      goal:
        "给定数组和目标值，返回任意一组索引使得两数之和等于目标。要求时间复杂度 O(n)，并附上伪代码。",
      submit_format:
        "请输出: (1) 核心思想(50字内) (2) 伪代码 (3) 边界用例 3 个 (4) 复杂度说明",
      rubric: [
        { criterion: "正确性", weight: 0.4 },
        { criterion: "时间复杂度", weight: 0.2 },
        { criterion: "边界用例覆盖", weight: 0.2 },
        { criterion: "表达清晰", weight: 0.2 },
      ],
      move_limit: 5,
      difficulty,
    };
  }
  if (theme === "review") {
    return {
      title: "界面/组件设计点评",
      goal:
        "对一段 UI 结构或组件代码（可自行假设）进行结构化点评，指出 3 个问题并给出具体改进建议。",
      submit_format:
        "请输出: (1) 问题列表(>=3) (2) 对应改进建议 (3) 如需重构，给出结构草图",
      rubric: [
        { criterion: "问题定位准确度", weight: 0.4 },
        { criterion: "建议可执行性", weight: 0.4 },
        { criterion: "表达清晰", weight: 0.2 },
      ],
      move_limit: 5,
      difficulty,
    };
  }
  // refactor
  return {
    title: "小函数重构（去坏味道）",
    goal:
      "针对一段存在坏味道的小函数（可自行假设），给出重构方案与重构后代码片段（可伪代码）。",
    submit_format:
      "请输出: (1) 问题点列表 (2) 重构方案 (3) 重构后代码片段 (4) 单元测试思路",
    rubric: [
      { criterion: "识别坏味道", weight: 0.3 },
      { criterion: "重构方案质量", weight: 0.4 },
      { criterion: "可测试性", weight: 0.2 },
      { criterion: "表达清晰", weight: 0.1 },
    ],
    move_limit: 5,
    difficulty,
  };
}

export async function startQuest(theme?: Theme, difficulty?: number) {
  const chosen: Theme = theme || (Math.random() < 0.34 ? "refactor" : Math.random() < 0.5 ? "algorithm" : "review");
  const quest = defaultQuest(chosen, difficulty || 2);
  const id = nanoid();
  const session: GameSession = { id, quest, acts: [], done: false };
  sessionStore.set(id, session);
  return session;
}

const JudgeOutput = z
  .object({
    feedback: z.string(),
    allow_submit: z.boolean().optional().default(false),
    badges: z.array(z.string()).optional().default([]),
    next_hint: z.string().optional(),
    final_score: z.number().optional(),
    summary: z.string().optional(),
  })
  .passthrough();

export async function judgeAct(session: GameSession, message: string) {
  session.acts.push({ message, timestamp: Date.now() });
  const movesLeft = Math.max(0, session.quest.move_limit - session.acts.length);

  const provider = getProvider();
  let out: z.infer<typeof JudgeOutput> = {
    feedback: "",
    allow_submit: movesLeft === 0,
    badges: [],
  };

  const baseSystem = `You are a fair and concise judge for a small coding/design quest. Always respond in strict JSON.`;
  const judgePrompt = `Quest:\n${session.quest.title}\nGoal: ${session.quest.goal}\nSubmit format: ${session.quest.submit_format}\nRubric: ${session.quest.rubric
    .map((r) => `${r.criterion}(${r.weight * 100}%)`)
    .join(", ")}\n\nPlayer message: ${message}\nMoves left: ${movesLeft}\nIf player wrote '提交' or 'submit', evaluate final_score 0-100 and summary.`;

  if (provider === "anthropic") {
    try {
      out = JudgeOutput.parse(
        await callAnthropicJSON(
          baseSystem,
          judgePrompt,
          [
            {
              name: "judge",
              description: "Return JSON with feedback, next_hint(optional), allow_submit(boolean), final_score(optional), summary(optional), badges(array)",
              input_schema: {
                type: "object",
                properties: {
                  feedback: { type: "string" },
                  next_hint: { type: "string" },
                  allow_submit: { type: "boolean" },
                  final_score: { type: "number" },
                  summary: { type: "string" },
                  badges: { type: "array", items: { type: "string" } },
                },
                required: ["feedback"],
              },
            },
          ],
          { type: "tool", name: "judge" },
        ),
      );
    } catch {
      out = { feedback: "评审出错了，请简化你的回答再试。", allow_submit: movesLeft === 0, badges: [] };
    }
  } else if (provider === "openai") {
    // Placeholder: if needed, can add OpenAI path. For 1-hour MVP we rely on Anthropic.
    out = { feedback: "未配置 Anthropic，先按规则继续；完成后可‘提交’。", allow_submit: movesLeft === 0, badges: [] };
  } else {
    // No LLM key: rule-based minimal feedback
    out = {
      feedback: message.length > 20 ? "思路清晰，继续细化。" : "信息太少，请展开你的思路。",
      allow_submit: movesLeft === 0,
      badges: [],
    };
  }

  // If final
  const isSubmit = /(^|\b)(提交|submit)(\b|$)/i.test(message) || out.final_score !== undefined;
  if (isSubmit || movesLeft === 0) {
    const score = Math.round(out.final_score ?? 60 + Math.random() * 30);
    session.done = true;
    session.score = Math.max(0, Math.min(100, score));
    session.badges = out.badges?.length ? out.badges : [session.score > 80 ? "优秀之星" : "参与之星"];
    session.summary = out.summary ?? "辛苦啦！完成了本关挑战。";
    return {
      judge: { feedback: out.feedback, next_hint: out.next_hint, allow_submit: false, final_score: session.score, summary: session.summary, badges: session.badges },
      moves_left: 0,
      done: true,
      result: { score: session.score, badges: session.badges, summary: session.summary },
    };
  }

  return { judge: { feedback: out.feedback, next_hint: out.next_hint, allow_submit: out.allow_submit, badges: out.badges }, moves_left: movesLeft };
}

