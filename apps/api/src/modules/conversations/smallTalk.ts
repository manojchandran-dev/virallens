/**
 * Greetings, thanks and bare acknowledgements ("ok", "hi", "thanks") are not questions about the documents.
 * Answering them locally gives a friendly reply, avoids a pointless retrieval + LLM call, and can never invent facts.
 * Only an exact match of the whole (normalised) message counts, so real questions always go through retrieval.
 */
const HINT = "Try asking something like “Summarize the key points”, “What numbers or dates are mentioned?” or a specific question about your documents.";

const GREETING = /^(hi+|hello+|hey+|hiya|yo|good (morning|afternoon|evening)|greetings)( there| team)?$/;
const THANKS = /^(thanks?|thank you|thx|ty|thanks a lot|thank you so much|many thanks|cheers)( a lot| so much)?$/;
const ACK = /^(ok(ay)?|k|kk|cool|nice|great|good|fine|sure|alright|got it|i see|understood|perfect|awesome|sounds good|makes sense|yes|yep|yeah|no|nope|nothing|hmm+|oh|ah+)$/;
const BYE = /^(bye|goodbye|see you|see ya|good night|cya)$/;

export function smallTalkReply(question: string): string | null {
  const q = question.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim();
  if (!q || q.length > 40) return null;
  if (GREETING.test(q)) return `Hi! I answer questions using only your uploaded documents, and I show the sources for every answer.\n\n${HINT}`;
  if (THANKS.test(q)) return "You're welcome! Ask another question whenever you like.";
  if (ACK.test(q)) return `Got it. Ask me anything about your documents whenever you're ready.\n\n${HINT}`;
  if (BYE.test(q)) return "Goodbye! Your chats are saved in the sidebar if you want to come back to them.";
  return null;
}
