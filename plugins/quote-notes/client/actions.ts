import type { PluginClientContext } from "@getpaseo/plugin/client";
import { buildSideChatSystemPrompt, sideChatTitle, type ChatTurn } from "./format";

type AgentHandle = ReturnType<PluginClientContext["paseo"]["agents"]["ref"]>;
const PARENT = "quote-notes.sideChatParent";

export function createSideChats(client: PluginClientContext, locale: () => string, mobile = false) {
  const { paseo } = client;
  // The metadata survives reloads. This small cache also covers newly created tabs
  // before Paseo has published their composer metadata.
  const parents = new Map<string, string>();
  const parentOf = (id: string) => {
    const cached = parents.get(id);
    if (cached) return cached;
    const parent = client.composers?.({ agentId: id })[0]?.agent.metadata?.[PARENT]
      ?? paseo.agents.ref(id).current?.()?.metadata?.[PARENT];
    return typeof parent === "string" ? parent : undefined;
  };
  function canAsk(agentId: string) {
    return typeof client.workspaceLayout === "function" && !parentOf(agentId);
  }

  async function ask(agentId: string, quote: string, question: string) {
    if (!canAsk(agentId)) throw new Error("请直接在当前侧聊中追问。");
    const main = paseo.agents.ref(agentId);
    const snapshot = main.current?.() ?? (await main.refresh())?.agent;
    if (!snapshot?.workspaceId) throw new Error("找不到主对话所在的工作区。");
    if (snapshot.metadata?.[PARENT]) throw new Error("请直接在当前侧聊中追问。");

    const layout = client.workspaceLayout(snapshot.workspaceId);
    const { tabs, panes } = layout.get();
    const prompt = `${quote}\n\n${question.trim()}`;
    const chat = tabs.find(tab => tab.panelId === "paseo/agent" &&
      typeof tab.params.agentId === "string" && parentOf(tab.params.agentId) === agentId);
    if (chat) {
      const existing = String(chat.params.agentId);
      parents.set(existing, agentId);
      if (mobile && chat.paneId === null) layout.move(chat.id, { type: "focused" });
      layout.focus(chat.id);
      await paseo.agents.ref(existing).send(prompt, { activeTurnBehavior: "queue" });
      return;
    }

    const turns = await readTurns(main, 120);
    const model = snapshot.model ?? snapshot.runtimeInfo?.model;
    const child = await paseo.workspaces.ref(snapshot.workspaceId).agents.create({
      config: {
        provider: model ? `${snapshot.provider}/${model}` : snapshot.provider,
        modeId: snapshot.currentModeId ?? undefined,
        thinkingOptionId: snapshot.thinkingOptionId ?? undefined,
        systemPrompt: buildSideChatSystemPrompt(turns, quote),
      },
      parent: agentId,
      metadata: { [PARENT]: agentId },
      title: sideChatTitle(question, locale()),
      prompt,
    });
    parents.set(child.id, agentId);
    const target = { panelId: "paseo/agent", params: { agentId: child.id } };
    if (mobile) {
      // A phone opens a read-only preview first. Promote it to an editable tab.
      const { tabId, paneId } = layout.open(target);
      if (paneId === null) layout.move(tabId, { type: "focused" });
      return;
    }
    const mainTab = tabs.find(tab => tab.panelId === "paseo/agent" && tab.params.agentId === agentId);
    const split = mainTab?.paneId && panes.filter(p => p.kind === "main").length === 1;
    try {
      layout.open(target, { placement: split
        ? { type: "split", paneId: mainTab.paneId!, side: "right", size: 0.35 }
        : { type: "beside" } });
    } catch {
      // A narrow workspace may refuse a split. The question has already been sent.
      layout.open(target);
    }
  }
  return { canAsk, ask };
}

/**
 * The conversation as user and assistant turns. The projected timeline merges
 * streamed chunks; text split by tool calls is joined back into one turn.
 */
export async function readTurns(agent: AgentHandle, limit: number): Promise<ChatTurn[]> {
  const page = await agent.timeline.refetch({ direction: "tail", limit, projection: "projected" });
  const turns: ChatTurn[] = [];
  for (const entry of page.entries) {
    const item = entry.item;
    if (item.type !== "user_message" && item.type !== "assistant_message") continue;
    const role = item.type === "user_message" ? "user" : "assistant";
    const last = turns[turns.length - 1];
    if (last && last.role === role) {
      last.text = `${last.text}\n\n${item.text}`;
    } else {
      turns.push({ role, text: item.text });
    }
  }
  return turns;
}
