export const mwapiToken = (env: Record<string, string | undefined> = process.env) => (env.MATH_MWAPI_AUTH_TOKEN || env.ANTHROPIC_AUTH_TOKEN || '').trim();
export const deepseekToken = (env: Record<string, string | undefined> = process.env) => (env.DEEPSEEK_API_KEY || env.AI_API_KEY || env.ANTHROPIC_AUTH_TOKEN || '').trim();
export const aiSecrets = (env: Record<string, string | undefined> = process.env) =>
  [env.ANTHROPIC_API_KEY, mwapiToken(env), deepseekToken(env)]
    .map(value => (value || '').trim())
    .filter(Boolean);

const number = (env: Record<string, string | undefined>, key: string, fallback: number, max: number) => {
  const value = env[key] === undefined || env[key] === '' ? fallback : Number(env[key]);
  if (!Number.isFinite(value) || value <= 0 || value > max) throw new Error(`Invalid ${key}.`);
  return value;
};

const PROVIDER_ENDPOINTS: Record<string, string> = {
  anthropic: 'https://api.anthropic.com/v1/messages',
  mwapi: 'https://api.mwapi.dev/v1/messages',
  deepseek: 'https://api.deepseek.com/anthropic/v1/messages'
};

function resolveEndpoint(provider: string, env: Record<string, string | undefined>) {
  const custom = env.AI_BASE_URL?.trim();
  if (!custom) return PROVIDER_ENDPOINTS[provider];
  if (!custom.startsWith('https://')) throw new Error('Invalid AI_BASE_URL.');
  const trimmed = custom.replace(/\/+$/, '');
  return trimmed.endsWith('/messages') ? trimmed : `${trimmed}/v1/messages`;
}

export function aiConfig(env: Record<string, string | undefined> = process.env) {
  const provider = env.AI_PROVIDER || 'anthropic';
  if (!['anthropic', 'mwapi', 'deepseek'].includes(provider)) throw new Error('Invalid AI_PROVIDER.');
  const model = env.AI_MODEL || (provider === 'deepseek' ? 'deepseek-flash' : 'claude-haiku-4-5-20251001');
  const prices = {
    'claude-haiku-4-5-20251001': { input: 1, output: 5 },
    'claude-sonnet-4-6': { input: 3, output: 15 },
    'deepseek-flash': { input: 0.3, output: 1.2 },
    'deepseek-v4-pro': { input: 1.32, output: 3.96 },
    'deepseek-chat': { input: 0.3, output: 1.2 },
    'deepseek-reasoner': { input: 1.32, output: 3.96 }
  };
  if (!Object.prototype.hasOwnProperty.call(prices, model)) throw new Error('AI_MODEL must use an explicitly priced model.');
  const enabled = env.AI_ENABLED === 'true';
  const secret = provider === 'mwapi' ? mwapiToken(env) : provider === 'deepseek' ? deepseekToken(env) : env.ANTHROPIC_API_KEY;
  if (enabled && !secret?.trim()) throw new Error('Missing server-side AI credential.');
  if (enabled && provider === 'mwapi' && (!env.AI_INPUT_USD_PER_MILLION || !env.AI_OUTPUT_USD_PER_MILLION)) {
    throw new Error('MWAPI requires explicit provider token prices for budget accounting.');
  }
  const modelPrices = prices[model as keyof typeof prices] as { input: number; output: number };
  return {
    enabled: enabled && Boolean(secret?.trim()),
    provider,
    endpoint: resolveEndpoint(provider, env),
    model,
    prices: provider === 'mwapi' || provider === 'deepseek' ? {
      input: number(env, 'AI_INPUT_USD_PER_MILLION', modelPrices.input, 1000),
      output: number(env, 'AI_OUTPUT_USD_PER_MILLION', modelPrices.output, 1000)
    } : modelPrices,
    lifetimeUsd: number(env, 'AI_LIFETIME_BUDGET_USD', 90, 100000),
    monthlyUsd: number(env, 'AI_MONTHLY_BUDGET_USD', 30, 100000),
    dailyUsd: number(env, 'AI_DAILY_BUDGET_USD', 5, 10000),
    userDailyUsd: env.AI_USER_DAILY_BUDGET_USD === 'unlimited'
      ? null : number(env, 'AI_USER_DAILY_BUDGET_USD', 0.15, 100),
    dailyRequests: number(env, 'AI_USER_DAILY_REQUESTS', 40, 1000),
    perMinute: number(env, 'AI_USER_REQUESTS_PER_MINUTE', 6, 100),
    ipPerMinute: number(env, 'AI_IP_REQUESTS_PER_MINUTE', 30, 1000),
    concurrency: number(env, 'AI_MAX_CONCURRENT_REQUESTS', 4, 100),
    timeoutMs: 45000
  };
}

export function aiRequestHeaders(
  config: { provider: string },
  env: Record<string, string | undefined> = process.env
): Record<string, string> {
  const base: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01'
  };
  if (config.provider === 'mwapi') return { ...base, Authorization: `Bearer ${mwapiToken(env)}` };
  if (config.provider === 'deepseek') return { ...base, 'x-api-key': deepseekToken(env) };
  return { ...base, 'x-api-key': (env.ANTHROPIC_API_KEY || '').trim() };
}

export function aiRequestBody<T extends Record<string, unknown>>(
  config: { provider: string; model: string },
  payload: T,
  env: Record<string, string | undefined> = process.env
) {
  if (config.provider === 'deepseek' && config.model === 'deepseek-flash' && env.AI_THINKING !== 'enabled') {
    return { ...payload, thinking: { type: 'disabled' } };
  }
  return payload;
}

export const aiError = (code: string, message: string) => ({ code, message });
