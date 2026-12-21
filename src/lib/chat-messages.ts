export type ChatMessage = {
  id: string;
  body: string;
  createdAt: string | Date;
  senderId: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  sender: { id: string; name: string; role: string };
};

function messageTime(message: ChatMessage) {
  const time = new Date(message.createdAt).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/** Keep local bubbles and fold in server messages without dropping either side. */
export function mergeChatMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const confirmed = new Map<string, ChatMessage>();
  for (const message of [...current, ...incoming]) {
    if (!message.id.startsWith("temp-")) confirmed.set(message.id, message);
  }

  const used = new Set<string>();
  const temps = current.filter((message) => message.id.startsWith("temp-"));
  const keptTemps = temps.filter((temp) => {
    const match = [...confirmed.values()].find((real) => {
      if (used.has(real.id)) return false;
      if (real.senderId !== temp.senderId || real.body !== temp.body) return false;
      if ((real.attachmentName ?? "") !== (temp.attachmentName ?? "")) return false;
      const realTime = messageTime(real);
      const tempTime = messageTime(temp);
      return realTime >= tempTime - 5_000 && realTime - tempTime < 60_000;
    });
    if (!match) return true;
    used.add(match.id);
    return false;
  });

  return [...confirmed.values(), ...keptTemps].sort((a, b) => messageTime(a) - messageTime(b));
}
