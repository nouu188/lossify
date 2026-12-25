import type {
  AiConversationDto,
  AiMessageDto,
  AiRunEvent,
} from "@/contracts/ai"

/** Stands for the ids the server gives in its first event. */
export const PENDING_ID = "pending"

const message = (
  role: AiMessageDto["role"],
  id: string,
  text: string,
  createdAt: string
): AiMessageDto => ({
  id,
  role,
  text,
  tools: [],
  proposals: [],
  outcome: null,
  createdAt,
})

/** The chat as it looks the moment someone presses Send: their message, and an empty answer. */
export function withQuestion(
  chat: AiConversationDto | null,
  text: string,
  now: string
): AiConversationDto {
  return {
    id: chat?.id ?? PENDING_ID,
    messages: [
      ...(chat?.messages ?? []),
      message("user", `question-${now}`, text, now),
      message("assistant", PENDING_ID, "", now),
    ],
  }
}

/** Takes the last question and its empty answer back out: the server did not accept it. */
export const withoutQuestion = (
  chat: AiConversationDto
): AiConversationDto | null =>
  chat.id === PENDING_ID
    ? null
    : { ...chat, messages: chat.messages.slice(0, -2) }

/** Applies one event of the running answer. */
export function applyEvent(
  chat: AiConversationDto,
  event: AiRunEvent
): AiConversationDto {
  const answer = chat.messages[chat.messages.length - 1]
  const change = (next: Partial<AiMessageDto>): AiConversationDto => ({
    ...chat,
    messages: [...chat.messages.slice(0, -1), { ...answer, ...next }],
  })
  switch (event.type) {
    case "started": {
      const messages = [
        ...chat.messages.slice(0, -1),
        { ...answer, id: event.messageId },
      ]
      // The server may have opened a new chat because the old one could not go on.
      return {
        id: event.conversationId,
        messages:
          event.conversationId === chat.id ? messages : messages.slice(-2),
      }
    }
    case "text":
      return change({ text: answer.text + event.delta })
    case "tool":
      return change({
        tools: [
          ...answer.tools.filter((t) => t.id !== event.tool.id),
          event.tool,
        ],
      })
    case "proposal":
      return change({ proposals: [...answer.proposals, event.proposal] })
    case "done":
      // A refused answer is not kept, so what had already arrived goes too.
      return change({
        outcome: event.outcome,
        ...(event.outcome === "refused" && { text: "", proposals: [] }),
      })
  }
}
