import { z } from 'zod';

const serverEnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1),
  GEMINI_MODEL: z.string().trim().min(1),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class ServerConfigError extends Error {
  constructor() {
    super('Server configuration error.');
    this.name = 'ServerConfigError';
  }
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse({
    GEMINI_API_KEY: source['GEMINI_API_KEY'],
    GEMINI_MODEL: source['GEMINI_MODEL'],
  });

  if (!result.success) {
    throw new ServerConfigError();
  }

  return result.data;
}

export function getServerEnv(): ServerEnv {
  return parseServerEnv(process.env);
}
