/**
 * Lossify AI contract (v1): consent, one streamed run, and proposals a person applies.
 *
 * CANONICAL COPY: <repo>/contracts/ai.ts  → synced to backend/src/contracts and frontend/src/contracts.
 *
 * Rules that shape this file:
 * - The assistant never writes. It creates proposals; a person applies them, with their own permissions.
 * - Consent is personal, versioned and can be withdrawn. Nothing is sent to the model without it.
 * - The app works fully when `configured` is false.
 */
import { z } from "zod"
import { idSchema } from "./api"
import { AI_CONSENT_VERSION, AI_LIMITS } from "./constants"
import { LANGUAGES } from "./language"
import { why } from "./problems"

export { AI_CONSENT_VERSION, AI_LIMITS }

/** GET /workspaces/:id/ai */
export interface AiStatusDto {
  /** The server has a model key, and whoever runs it lets this club use it. */
  configured: boolean
  /** A club admin switched it on. */
  enabled: boolean
  /** When the caller agreed to the current text; null = not agreed (or withdrawn). */
  consentedAt: string | null
  /** The caller asked to be left out of everyone's AI requests. Counts in every club, also after leaving one and joining again. */
  excluded: boolean
  /** Shown in "About this AI". */
  model: string | null
  messagesLeftToday: number
}

/** PUT /workspaces/:id/ai/me */
export const updateMyAiSchema = z
  .object({
    /** true needs `adult: true` and the version of the text the person saw. */
    consent: z.boolean().optional(),
    consentVersion: z.number().int().optional(),
    adult: z.boolean().optional(),
    excluded: z.boolean().optional(),
  })
  .refine((v) => v.consent !== undefined || v.excluded !== undefined, { error: "Nothing to update" })
  .refine((v) => v.consent !== true || v.adult === true, {
    error: why("ai/adults"),
    path: ["adult"],
  })
  .refine((v) => v.consent !== true || v.consentVersion === AI_CONSENT_VERSION, {
    error: why("ai/new-text"),
    path: ["consentVersion"],
  })
export type UpdateMyAiInput = z.infer<typeof updateMyAiSchema>

export const AI_TOOLS = [
  "get_show",
  "get_my_schedule",
  "list_rehearsals",
  "find_times",
  "check_show",
  "search_songs",
  "propose_song",
  "propose_move",
  "propose_part",
  "propose_key",
  "propose_rehearsal",
] as const
export type AiToolName = (typeof AI_TOOLS)[number]

/** What the assistant looked at, shown to the person. */
export interface AiToolUseDto {
  id: string
  name: AiToolName
  state: "running" | "done" | "failed"
}

export const AI_PROPOSAL_KINDS = ["song", "move", "part", "key", "rehearsal"] as const
export type AiProposalKind = (typeof AI_PROPOSAL_KINDS)[number]

export interface AiProposalDto {
  id: string
  kind: AiProposalKind
  spaceId: string
  /** "Thêm “Nàng Thơ” vào Đề xuất". Like everything here in the language that was on the screen when it was written. */
  title: string
  changes: { label: string; before: string | null; after: string }[]
  /** Things to know before applying. Never blocking. */
  warnings: string[]
  status: "pending" | "applied" | "discarded" | "expired"
  expiresAt: string
}

/** Why a run ended. Everything except "complete" gets its own sentence in the chat. */
export const AI_OUTCOMES = [
  "complete",
  "too-long",
  "step-limit",
  "refused",
  "stopped",
  "busy",
  "spend-limit",
  "failed",
] as const
export type AiOutcome = (typeof AI_OUTCOMES)[number]

export interface AiMessageDto {
  id: string
  role: "user" | "assistant"
  /** Can be empty for an answer that did not end with "complete". */
  text: string
  tools: AiToolUseDto[]
  proposals: AiProposalDto[]
  /** How the answer ended. null for the person's own messages. */
  outcome: AiOutcome | null
  createdAt: string
}

/** GET /workspaces/:id/ai/conversation — the caller's latest chat, or null. */
export interface AiConversationDto {
  id: string
  messages: AiMessageDto[]
}

/** GET /workspaces/:id/ai/history — every stored chat of the caller, newest first, as a download. */
export interface AiHistoryDto {
  exportedAt: string
  chats: AiConversationDto[]
}

/** POST /workspaces/:id/ai/runs — answers with an event stream of AiRunEvent. */
export const startAiRunSchema = z.object({
  /**
   * Omitted = start a new chat. The server also starts a new one when this chat cannot go on (too long,
   * deleted, or written with an older version of the AI): use the id in the "started" event.
   */
  conversationId: idSchema.optional(),
  message: z
    .string()
    .trim()
    .min(1, { error: why("message/missing") })
    .max(AI_LIMITS.messageMax, { error: why("message/too-long", { max: AI_LIMITS.messageMax }) }),
  /** The show on screen, so "this show" means something. */
  spaceId: idSchema.optional(),
  /** The language on the screen, for suggestions and for a question that shows no language. Omitted: that of the account. */
  language: z.enum(LANGUAGES).optional(),
})
export type StartAiRunInput = z.infer<typeof startAiRunSchema>

export type AiRunEvent =
  /** messageId is the answer's id: reports and proposals refer to it. */
  | { type: "started"; conversationId: string; messageId: string }
  | { type: "text"; delta: string }
  | { type: "tool"; tool: AiToolUseDto }
  | { type: "proposal"; proposal: AiProposalDto }
  | { type: "done"; outcome: AiOutcome; messagesLeftToday: number }

export const AI_REPORT_REASONS = ["wrong", "unsafe", "private", "other"] as const
export type AiReportReason = (typeof AI_REPORT_REASONS)[number]

/** POST /workspaces/:id/ai/reports — goes to the club's admins, never to the model provider. */
export const reportAiMessageSchema = z.object({
  conversationId: idSchema,
  messageId: idSchema,
  reason: z.enum(AI_REPORT_REASONS),
  /** Only with this is the text shown to admins. */
  includeText: z.boolean().default(false),
})
export type ReportAiMessageInput = z.infer<typeof reportAiMessageSchema>

export interface AiReportDto {
  id: string
  reason: AiReportReason
  text: string | null
  createdAt: string
}
