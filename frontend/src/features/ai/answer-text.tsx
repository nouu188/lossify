import { answerBlocks } from "@/features/ai/answer-blocks"

/** The answer as paragraphs and lists. Plain text on purpose: no links, images or markup can come out of it. */
export function AnswerText({ text }: { text: string }) {
  if (!text) return null
  return (
    <div className="grid max-w-full gap-2 text-base wrap-anywhere md:text-sm md:leading-relaxed">
      {answerBlocks(text).map((block, i) =>
        block.kind === "list" ? (
          <ul
            key={i}
            className="grid list-disc gap-1 pl-5 marker:text-muted-foreground"
          >
            {block.lines.map((line, j) => (
              <li key={j}>{line}</li>
            ))}
          </ul>
        ) : (
          <p key={i} className="text-pretty whitespace-pre-line">
            {block.lines.join("\n")}
          </p>
        )
      )}
    </div>
  )
}
