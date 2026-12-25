/**
 * Version 2 of the consent text. Every sentence must stay true of the code, and say the same in both languages. When
 * its meaning changes, raise AI_CONSENT_VERSION in contracts/constants.ts: everyone is asked again.
 */
export const consent = {
  title: "Turn on Lossify AI?",
  body: (club: string) => [
    "When you ask something, Lossify sends your message and the parts of your shows it needs, such as song titles, keys and rehearsal times, to Anthropic, the US company that runs the AI model. We swap the member names we recognise for codes and never send emails, photos or sign-in details.",
    "Anthropic normally deletes this within 30 days, or keeps it longer if a message is flagged for misuse, and doesn't train its models on it. Your chats stay in Lossify for 30 days.",
    `${club} is responsible for your data: ask your club admins. You can turn this off, download your chats or delete them at any time.`,
  ],
  adult: "I'm 18 or older",
  agree: "Turn on AI",
  decline: "Not now",
  more: "How it works",
  failed: "Couldn't turn on Lossify AI. Try again.",
}
