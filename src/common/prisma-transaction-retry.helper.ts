import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

interface RetryOptions {
  operationName: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  logger?: Logger;
}

export async function runWithSerializableRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 30;
  const logger = options.logger ?? new Logger('SerializableRetry');

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      const retryable = isSerializableFailure(error);
      const isLastAttempt = attempt === maxAttempts;
      if (!retryable || isLastAttempt) {
        throw error;
      }

      const jitter = Math.floor(Math.random() * baseDelayMs);
      const delayMs = baseDelayMs * attempt + jitter;
      logger.warn(
        `${options.operationName}: serialization failure on attempt ${attempt}/${maxAttempts}, retrying in ${delayMs}ms`,
      );
      await sleep(delayMs);
    }
  }

  throw lastError;
}

function isSerializableFailure(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // P2034 is Prisma's transaction conflict/deadlock/serialization failure code.
    if (error.code === 'P2034') {
      return true;
    }
  }

  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return message.includes('could not serialize access') || message.includes('serialization failure');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

