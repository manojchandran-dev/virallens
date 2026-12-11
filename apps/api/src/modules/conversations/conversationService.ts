import type { Prisma } from "@prisma/client";
import { smallTalkReply } from "./smallTalk.js";
import { titleFromQuestion } from "./title.js";
import type {
  CitationDto,
  ConversationDetailDto,
  ConversationDto,
  CreateConversationBody,
  MessageDto,
  Paginated,
  PaginationQuery,
  SendMessageResponse,
} from "@virallens/contracts";
import type { Database } from "../../shared/db.js";
import { Errors } from "../../shared/errors.js";
import type { Embedder } from "../embeddings/embedder.js";
import { finalizeAnswer } from "../generation/citations.js";
import { NOT_FOUND_ANSWER, type AnswerGenerator, type SourceExcerpt } from "../generation/types.js";
import { isEvidenceSufficient, type RetrievalService } from "../retrieval/retrievalService.js";

export interface RagConfig {
  topK: number;
  minSimilarity: number;
  historyTurns: number;
}

type ConversationRow = Prisma.ConversationGetPayload<{ include: { documents: true } }>;

const toConversationDto = (c: ConversationRow): ConversationDto => ({
  id: c.id,
  title: c.title,
  documentIds: c.documents.map((d) => d.documentId),
  createdAt: c.createdAt.toISOString(),
  updatedAt: c.updatedAt.toISOString(),
});

interface StoredMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: Prisma.JsonValue;
  createdAt: Date;
}

const toMessageDto = (m: StoredMessage, answerable?: boolean): MessageDto => ({
  id: m.id,
  role: m.role,
  content: m.content,
  citations: (m.citations ?? []) as unknown as CitationDto[],
  ...(answerable === undefined ? {} : { answerable }),
  createdAt: m.createdAt.toISOString(),
});

export class ConversationService {
  constructor(
    private readonly db: Database,
    private readonly embedder: Embedder,
    private readonly retrieval: RetrievalService,
    private readonly generator: AnswerGenerator,
    private readonly cfg: RagConfig,
  ) {}

  async create(userId: string, body: CreateConversationBody): Promise<ConversationDto> {
    const ids = [...new Set(body.documentIds)];
    return this.db.withTenant(userId, async (tx) => {
      // RLS + explicit userId: foreign documents are simply invisible.
      const docs = await tx.document.findMany({
        where: { id: { in: ids }, userId, status: "READY", activeVersionId: { not: null } },
        select: { id: true, title: true },
      });
      if (docs.length !== ids.length) throw Errors.badRequest("DOCUMENTS_NOT_AVAILABLE", "One or more documents do not exist or are not ready");
      // No ids = scoped to all of the user's documents (resolved on every question, so later uploads are included).
      const title = body.title ?? (docs.length === 0 ? "New chat" : docs.length === 1 ? docs[0]!.title : `${docs[0]!.title} +${docs.length - 1} more`).slice(0, 120);
      const conv = await tx.conversation.create({
        data: { userId, title, documents: { create: docs.map((d) => ({ documentId: d.id, userId })) } },
        include: { documents: true },
      });
      return toConversationDto(conv);
    });
  }

  async list(userId: string, q: PaginationQuery): Promise<Paginated<ConversationDto>> {
    return this.db.withTenant(userId, async (tx) => {
      const [total, rows] = await Promise.all([
        tx.conversation.count({ where: { userId } }),
        tx.conversation.findMany({
          where: { userId },
          include: { documents: true },
          orderBy: { updatedAt: "desc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
      ]);
      return {
        data: rows.map(toConversationDto),
        pagination: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
      };
    });
  }

  async get(userId: string, id: string): Promise<ConversationDetailDto> {
    return this.db.withTenant(userId, async (tx) => {
      const conv = await tx.conversation.findFirst({ where: { id, userId }, include: { documents: true } });
      if (!conv) throw Errors.notFound("Conversation");
      const messages = await tx.message.findMany({ where: { conversationId: id, userId }, orderBy: { createdAt: "asc" }, take: 500 });
      return { ...toConversationDto(conv), messages: messages.map((m) => toMessageDto(m)) };
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.db.withTenant(userId, (tx) => tx.conversation.deleteMany({ where: { id, userId } }));
  }

  /**
   * RAG turn. Network calls (embedding, LLM) happen outside database
   * transactions so no connection is held while waiting on third parties.
   */
  async ask(userId: string, conversationId: string, question: string): Promise<SendMessageResponse> {
    // Start the (slow, external) query embedding right away, in parallel with the context lookup.
    const chat = smallTalkReply(question);
    const embeddingPromise = chat ? null : this.embedder.embedQuery(question);
    embeddingPromise?.catch(() => undefined); // surfaced below; avoids an unhandled rejection if the context lookup fails first

    const ctx = await this.db.withTenant(userId, async (tx) => {
      const conv = await tx.conversation.findFirst({ where: { id: conversationId, userId }, include: { documents: true } });
      if (!conv) throw Errors.notFound("Conversation");
      const history = await tx.message.findMany({
        where: { conversationId, userId },
        orderBy: { createdAt: "desc" },
        take: this.cfg.historyTurns * 2,
        select: { role: true, content: true },
      });
      // Only documents that are still READY (not deleting/failed) may be searched.
      // A conversation with no pinned documents searches all of the user's ready documents.
      const pinned = conv.documents.map((d) => d.documentId);
      const available = await tx.document.findMany({
        where: { ...(pinned.length > 0 ? { id: { in: pinned } } : {}), userId, status: "READY", activeVersionId: { not: null } },
        select: { id: true },
        take: 500,
      });
      return { documentIds: available.map((d) => d.id), history: history.reverse() };
    });
    if (ctx.documentIds.length === 0) throw Errors.conflict("NO_DOCUMENTS", "No documents are available to search yet. Upload a PDF and wait until it is ready.");

    // First question: ask the model for a clean, spell-corrected title in parallel with retrieval (best effort).
    const firstTurn = ctx.history.length === 0;
    const titlePromise: Promise<string | null> = firstTurn && this.generator.suggestTitle ? this.generator.suggestTitle(question) : Promise.resolve(null);

    // Greetings / acknowledgements need no retrieval and no model call. The embedding call stays outside any DB transaction.
    const queryEmbedding = embeddingPromise ? await embeddingPromise : null;
    const chunks = queryEmbedding
      ? await this.db.withTenant(userId, (tx) =>
          this.retrieval.retrieve(tx, { userId, documentIds: ctx.documentIds, queryText: question, queryEmbedding, topK: this.cfg.topK, embeddingModel: this.embedder.model }),
        )
      : [];

    let answer: { answerable: boolean; answer: string; citations: CitationDto[] };
    if (chat) {
      answer = { answerable: true, answer: chat, citations: [] };
    } else if (!isEvidenceSufficient(chunks, this.cfg.minSimilarity)) {
      answer = { answerable: false, answer: NOT_FOUND_ANSWER, citations: [] };
    } else {
      const sources: SourceExcerpt[] = chunks.map((c, i) => ({
        sourceId: `S${i + 1}`,
        documentId: c.documentId,
        documentName: c.documentName,
        versionNumber: c.versionNumber,
        page: c.pageNumber,
        content: c.content,
      }));
      const history = ctx.history.map((m) => ({ role: m.role === "USER" ? ("user" as const) : ("assistant" as const), content: m.content }));
      const raw = await this.generator.generate({ question, history: normalizeHistory(history), sources });
      answer = finalizeAnswer(raw, sources);
    }

    const title = cleanTitle(await titlePromise) ?? titleFromQuestion(question);
    return this.db.withTenant(userId, async (tx) => {
      const user = await tx.message.create({ data: { conversationId, userId, role: "USER", content: question } });
      const assistant = await tx.message.create({
        data: {
          conversationId,
          userId,
          role: "ASSISTANT",
          content: answer.answer,
          citations: answer.citations as unknown as Prisma.InputJsonValue,
        },
      });
      // Like ChatGPT/Claude: the first question becomes the conversation title.
      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date(), ...(firstTurn ? { title } : {}) },
      });
      return { userMessage: toMessageDto(user), assistantMessage: toMessageDto(assistant, answer.answerable) };
    });
  }
}

/** The Messages API needs alternating roles starting with "user". */
function normalizeHistory(turns: Array<{ role: "user" | "assistant"; content: string }>) {
  const out: typeof turns = [];
  for (const t of turns) {
    if (out.length === 0 && t.role !== "user") continue;
    if (out.at(-1)?.role === t.role) out.pop();
    out.push(t);
  }
  if (out.at(-1)?.role === "user") out.pop();
  return out;
}

/** Model titles are untrusted text: single line, no quotes, bounded length. */
function cleanTitle(raw: string | null): string | null {
  const t = (raw ?? "").split("\n")[0]!.replace(/["“”`*#]/g, "").replace(/[.!?:\s]+$/, "").trim();
  if (t.length < 2) return null;
  const cut = t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}
