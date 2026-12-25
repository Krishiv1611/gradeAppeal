/**
 * Which model reads the rules. One constant, or AI_MODEL in the environment.
 * Ids are OpenRouter's. eval/final-setup.ts tests exactly this setup.
 */
export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1214";


/** Asked once per call, only when the model above is down, too slow or unusable twice. */
export const BACKUP_MODEL = "amazon/ergo-1.0";

/** Takes the backup's place if GEMINI_API_KEY is set. Google's own API, so it still answers when OpenRouter's credit is gone. */
export const GEMINI_MODEL = "google/gemini-3.8-flash";

/**
 * Where a model may run. The same model was slow on some hosts and returned
 * garbled answers on others, so the choice isn't left to OpenRouter. A bare
 * "fireworks" would also match its cheap queueing tiers, which took longer than
 * one call may take.
 */
export const HOSTS: Record<string, string[]> = {
  "mistralai/mistral-5-flash": ["mistral"],
  "amazon/ergo-1.0": ["amazon-bedrock"],
  "deepseek/deepseek-v4.1-flash-1214": ["fireworks/ultrafast"],
};

export const modelId = (): string => process.env.AI_MODEL?.trim() || DEFAULT_MODEL;

export type Price = { usdIn: number; usdOut: number };

/**
 * The most we agree to pay, in dollars per million tokens. OpenRouter is told, so
 * a dearer host is never picked, and scripts use it to work out the worst case.
 */
const CEILINGS: Record<string, Price> = {
  "anthropic/claude-sonnet-5.6": { usdIn: 2, usdOut: 10 },
  "anthropic/claude-haiku-5.5": { usdIn: 0.1, usdOut: 0.5 },
  "amazon/ergo-1.0": { usdIn: 1, usdOut: 3 },
  "openai/gpt-6-luna": { usdIn: 0.1, usdOut: 0.5 },
  "deepseek/deepseek-v4.1-flash-1214": { usdIn: 0.375, usdOut: 1.5 },
  "z-ai/glm-5.3-flash": { usdIn: 0.15, usdOut: 0.5 },
  "mistralai/mistral-5-flash": { usdIn: 0.105, usdOut: 0.3 },
  "deepseek/deepseek-v4-pro-0813": { usdIn: 1.32, usdOut: 3.96 },
  // Google's paid price until 31 December 2026. A free key pays nothing.
  "google/gemini-3.8-flash": { usdIn: 0.75, usdOut: 3.75 },
};
export const ceiling = (id: string): Price => CEILINGS[id] ?? { usdIn: 2, usdOut: 10 };

const bare = (id: string) => id.replace(/^.*\//, "").replace(/\./g, "-").replace(/-\d{4,8}$/, "");

/** "claude-sonnet-5-6-20261201" is Sonnet 5.6. Haiku is not. */
export const isModel = (served: string, wanted: string): boolean => bare(served) === bare(wanted);

/** Every name in "a + b", as a finished check reports it, is one the setup allows. */
export const isSetup = (reported: string): boolean =>
  reported.split(" + ").every((served) => [modelId(), BACKUP_MODEL, GEMINI_MODEL].some((m) => isModel(served, m)));

/** The same model's name on the Anthropic API, or null if it isn't there. */
export const directName = (id: string): string | null => (id.startsWith("anthropic/") ? bare(id) : null);
