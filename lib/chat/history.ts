export type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

/**
 * Limits for one /api/chat request, shared so the client never sends what the
 * server refuses. A full window at these sizes stays under the API's 64kb body
 * limit even when every character takes three bytes.
 */
export const MAX_MESSAGES = 20;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_REPLY_LENGTH = 1500;

export const getMaxLength = (role: ChatHistoryMessage["role"]): number =>
  role === "assistant" ? MAX_REPLY_LENGTH : MAX_MESSAGE_LENGTH;

/** The latest messages that fit in one request, starting with a user message as Gemini requires. */
export function getRecentMessages(messages: ChatHistoryMessage[]): ChatHistoryMessage[] {
  const recent = messages.slice(-MAX_MESSAGES);

  return recent.slice(recent.findIndex((message) => message.role === "user")).map((message) => ({
    role: message.role,
    // Cutting can split an emoji in two, so drop a leftover first half.
    content: message.content.slice(0, getMaxLength(message.role)).replace(/[\ud800-\udbff]$/, ""),
  }));
}
