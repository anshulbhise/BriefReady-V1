import { z } from 'zod';
import { DECISION_IDS, PROJECT_TYPES } from './catalogue.js';

export const REVIEW_LABELS = ['confirmed', 'unclear', 'missing'] as const;
export const REVIEW_CATEGORIES = [
  'deliverable',
  'feature',
  'constraint',
  'date',
  'responsibility',
  'content',
  'design',
  'technical',
  'budget',
  'other',
] as const;
export const REVIEW_SOURCES = ['request', 'user'] as const;
export const DECISION_STATUSES = ['settled', 'vague', 'not_stated', 'not_applicable'] as const;
export const AI_FAILURE_CODES = [
  'key_missing',
  'model_not_found',
  'auth_failed',
  'quota_or_rate',
  'timeout',
  'blocked_response',
  'invalid_json',
  'network',
  'provider_unavailable',
  'unknown',
] as const;
export const AI_STATUS_CODES = ['ok', ...AI_FAILURE_CODES] as const;

export const MAX_REQUEST_CHARS = 8000;
export const MAX_AUDIENCE_WHO_CHARS = 100;
export const MAX_AUDIENCE_PURPOSE_CHARS = 300;
export const MAX_TITLE_CHARS = 120;
export const MAX_REASON_CHARS = 240;
export const MAX_QUESTION_CHARS = 200;
export const MAX_ITEMS = 60;
export const MAX_BODY_BYTES = 20 * 1024;

export const DecisionIdSchema = z.enum(DECISION_IDS);
export const ProjectTypeSchema = z.enum(PROJECT_TYPES);
export const ReviewLabelSchema = z.enum(REVIEW_LABELS);
export const ReviewCategorySchema = z.enum(REVIEW_CATEGORIES);
export const ReviewSourceSchema = z.enum(REVIEW_SOURCES);
export const DecisionStatusSchema = z.enum(DECISION_STATUSES);
export const AiFailureCodeSchema = z.enum(AI_FAILURE_CODES);
export const AiStatusCodeSchema = z.enum(AI_STATUS_CODES);

export type AiFailureCode = z.infer<typeof AiFailureCodeSchema>;
export type AiStatusCode = z.infer<typeof AiStatusCodeSchema>;

export const ReviewItemSchema = z
  .strictObject({
    id: z.string().min(1).max(64),
    label: ReviewLabelSchema,
    category: ReviewCategorySchema,
    title: z.string().min(1).max(MAX_TITLE_CHARS),
    quote: z.string().nullable(),
    start: z.number().int().nonnegative().nullable(),
    end: z.number().int().nonnegative().nullable(),
    reason: z.string().min(1).max(MAX_REASON_CHARS),
    source: ReviewSourceSchema,
    decisionId: DecisionIdSchema.nullable(),
    question: z.string().min(1).max(MAX_QUESTION_CHARS).optional(),
  })
  .superRefine((item, ctx) => {
    if (item.label === 'missing') {
      if (item.quote !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Missing items must have quote set to null.',
          path: ['quote'],
        });
      }
      if (item.start !== null || item.end !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Missing items must have null offsets.',
          path: ['start'],
        });
      }
      return;
    }

    if (item.quote === null || item.quote.trim().length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Confirmed and unclear items require a non-empty quote.',
        path: ['quote'],
      });
    }

    if (item.start === null || item.end === null || item.end <= item.start) {
      ctx.addIssue({
        code: 'custom',
        message: 'Confirmed and unclear items require valid start and end offsets.',
        path: ['start'],
      });
    }
  });

export type ReviewItem = z.infer<typeof ReviewItemSchema>;

export const AnalyzeAudienceSchema = z.strictObject({
  who: z.string().max(MAX_AUDIENCE_WHO_CHARS).optional(),
  purpose: z.string().max(MAX_AUDIENCE_PURPOSE_CHARS).optional(),
});

export const AnalyzeRequestSchema = z.strictObject({
  request: z
    .string()
    .min(1)
    .max(MAX_REQUEST_CHARS)
    .refine((value) => value.trim().length >= 1, {
      message: 'Request must contain non-whitespace text.',
    }),
  audience: AnalyzeAudienceSchema.optional(),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const AnalyzeMetaSchema = z.strictObject({
  aiUsed: z.boolean(),
  aiStatus: AiStatusCodeSchema,
  droppedItems: z.number().int().nonnegative(),
  warnings: z.array(z.string().max(MAX_REASON_CHARS)),
  projectType: ProjectTypeSchema.optional(),
});

export const AnalyzeResponseSchema = z.strictObject({
  items: z.array(ReviewItemSchema).max(MAX_ITEMS),
  meta: AnalyzeMetaSchema,
});

export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

export const AiExtractedItemSchema = z.strictObject({
  label: z.enum(['confirmed', 'unclear']),
  category: ReviewCategorySchema,
  title: z
    .string()
    .min(1)
    .max(MAX_TITLE_CHARS * 2),
  quote: z.string().min(1).max(MAX_REQUEST_CHARS),
  reason: z
    .string()
    .min(1)
    .max(MAX_REASON_CHARS * 2),
  question: z
    .string()
    .max(MAX_QUESTION_CHARS * 2)
    .nullable()
    .optional(),
});

export const AiDecisionEntrySchema = z.strictObject({
  decisionId: DecisionIdSchema,
  status: DecisionStatusSchema,
  title: z
    .string()
    .max(MAX_TITLE_CHARS * 2)
    .optional(),
  quote: z.string().max(MAX_REQUEST_CHARS).nullable(),
  reason: z.string().max(MAX_REASON_CHARS * 2),
  question: z
    .string()
    .max(MAX_QUESTION_CHARS * 2)
    .nullable()
    .optional(),
});

export const AiRawOutputSchema = z.strictObject({
  projectType: ProjectTypeSchema.optional(),
  items: z.array(AiExtractedItemSchema).max(100),
  decisions: z.array(AiDecisionEntrySchema).max(30),
});

export type AiRawOutput = z.infer<typeof AiRawOutputSchema>;
export type AiExtractedItem = z.infer<typeof AiExtractedItemSchema>;
export type AiDecisionEntry = z.infer<typeof AiDecisionEntrySchema>;
