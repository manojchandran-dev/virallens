// Hand-off of the first question from the "new chat" screen to the conversation page.
// sessionStorage (not the URL) so the question text never ends up in logs or history.
const key = (id: string) => `pending-question:${id}`;

export function setPendingQuestion(id: string, question: string): void {
  try { sessionStorage.setItem(key(id), question); } catch { /* storage unavailable: user can retype */ }
}

export function takePendingQuestion(id: string): string | null {
  try {
    const q = sessionStorage.getItem(key(id));
    if (q !== null) sessionStorage.removeItem(key(id));
    return q;
  } catch { return null; }
}

/** Read without consuming, so the page can render the question bubble before the send starts. */
export function peekPendingQuestion(id: string): string | null {
  try { return sessionStorage.getItem(key(id)); } catch { return null; }
}
