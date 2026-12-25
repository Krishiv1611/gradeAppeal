/**
 * Which model reads the rules. One constant, or AI_MODEL in the environment.
 * Ids are OpenRouter's. eval/bakeoff.ts is how the default is chosen.
 */
export const DEFAULT_MODEL = "anthropic/claude-sonnet-5.6";

export const modelId = (): string => process.env.AI_MODEL?.trim() || DEFAULT_MODEL;

export type Price = { usdIn: number; usdOut: number };

/**
 * The most we agree to pay, in dollars per million tokens. OpenRouter is told, so
 * a dearer host is never picked, and scripts use it to work out the worst case.
 */
const CEILINGS: Record<string, Price> = {
  "anthropic/claude-sonnet-5.6": { usdIn: 2, usdOut: 10 },
  "anthropic/claude-haiku-5.5": { usdIn: 0.1, usdOut: 0.5 },
  "openai/gpt-6-luna": { usdIn: 0.1, usdOut: 0.5 },
  "deepseek/deepseek-v4.1-flash-1214": { usdIn: 0.15, usdOut: 0.6 },
  "z-ai/glm-5.3-flash": { usdIn: 0.15, usdOut: 0.5 },
  "mistralai/mistral-5-flash": { usdIn: 0.105, usdOut: 0.3 },
  "deepseek/deepseek-v4-pro-0813": { usdIn: 1.32, usdOut: 3.96 },
};
export const ceiling = (id: string): Price => CEILINGS[id] ?? { usdIn: 2, usdOut: 10 };

const bare = (id: string) => id.replace(/^.*\//, "").replace(/\./g, "-").replace(/-\d{4,8}$/, "");

/** "claude-sonnet-5-6-20261201" is Sonnet 5.6. Haiku is not. */
export const isModel = (served: string, wanted: string): boolean => bare(served) === bare(wanted);

/** The same model's name on the Anthropic API, or null if it isn't there. */
export const directName = (id: string): string | null => (id.startsWith("anthropic/") ? bare(id) : null);
