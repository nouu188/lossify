import type { RehearsalReply } from '../../contracts/api';

export interface Answers extends Record<RehearsalReply, number> {
  /** Called, but no answer yet. */
  waiting: string[];
}

/** Answers of the people who are called. Those of somebody who is not on the songs any more do not count. */
export function countAnswers(
  called: string[],
  replies: { memberId: string; reply: string }[],
): Answers {
  const replyOf = new Map(replies.map((r) => [r.memberId, r.reply]));
  const answers: Answers = { yes: 0, late: 0, no: 0, waiting: [] };
  for (const memberId of called) {
    const reply = replyOf.get(memberId) as RehearsalReply | undefined;
    if (reply) answers[reply]++;
    else answers.waiting.push(memberId);
  }
  return answers;
}
