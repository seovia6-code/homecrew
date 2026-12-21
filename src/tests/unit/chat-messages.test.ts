import { describe, expect, it } from "vitest";
import { mergeChatMessages, type ChatMessage } from "@/lib/chat-messages";

function message(partial: Partial<ChatMessage> & Pick<ChatMessage, "id" | "body" | "senderId">): ChatMessage {
  return {
    createdAt: "2026-12-21T10:00:00.000Z",
    sender: { id: partial.senderId, name: "Sam", role: "CLIENT" },
    ...partial,
  };
}

describe("mergeChatMessages()", () => {
  it("keeps a message that was just typed when the server list is still old", () => {
    const sent = message({
      id: "temp-1",
      body: "Hi now",
      senderId: "me",
      createdAt: "2026-12-21T10:00:05.000Z",
    });
    const previous = message({ id: "old", body: "Hello", senderId: "them", createdAt: "2026-12-21T09:00:00.000Z" });

    const merged = mergeChatMessages([previous, sent], [previous]);

    expect(merged.map((item) => item.id)).toEqual(["old", "temp-1"]);
  });

  it("replaces the local bubble once the saved message arrives", () => {
    const sent = message({
      id: "temp-1",
      body: "Hi now",
      senderId: "me",
      createdAt: "2026-12-21T10:00:05.000Z",
    });
    const saved = message({
      id: "real-1",
      body: "Hi now",
      senderId: "me",
      createdAt: "2026-12-21T10:00:05.200Z",
    });

    const merged = mergeChatMessages([sent], [saved]);

    expect(merged.map((item) => item.id)).toEqual(["real-1"]);
  });

  it("adds the other person's message without dropping yours", () => {
    const mine = message({ id: "real-1", body: "Hi now", senderId: "me" });
    const theirs = message({
      id: "real-2",
      body: "On my way",
      senderId: "them",
      createdAt: "2026-12-21T10:00:08.000Z",
    });

    const merged = mergeChatMessages([mine], [mine, theirs]);

    expect(merged.map((item) => item.body)).toEqual(["Hi now", "On my way"]);
  });
});
