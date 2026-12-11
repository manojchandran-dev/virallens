import { z } from "zod";

// ---------- Shared primitives ----------
export const uuid = z.string().uuid();

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export interface Paginated<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ApiErrorBody {
  error: { code: string; message: string; requestId?: string; details?: unknown };
}

// ---------- Auth ----------
export const registerBody = z.object({
  email: z.string().trim().min(1, "Enter your email").toLowerCase().email("Enter a valid email address").max(254),
  name: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
  password: z.string().min(10, "Use at least 10 characters").max(128, "Password is too long"),
});
export type RegisterBody = z.infer<typeof registerBody>;

export const loginBody = z.object({
  email: z.string().trim().min(1, "Enter your email").toLowerCase().email("Enter a valid email address").max(254),
  password: z.string().min(1, "Enter your password").max(128),
});
export type LoginBody = z.infer<typeof loginBody>;

export interface UserDto {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

// ---------- Documents ----------
export const documentStatus = z.enum(["UPLOADED", "PROCESSING", "READY", "FAILED", "DELETING", "DELETED"]);
export type DocumentStatus = z.infer<typeof documentStatus>;
export const versionStatus = z.enum(["UPLOADED", "PROCESSING", "READY", "FAILED", "SUPERSEDED"]);
export type VersionStatus = z.infer<typeof versionStatus>;

export interface DocumentVersionDto {
  id: string;
  versionNumber: number;
  status: VersionStatus;
  originalFilename: string;
  sizeBytes: number;
  pageCount: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface DocumentDto {
  id: string;
  title: string;
  status: DocumentStatus;
  activeVersionId: string | null;
  /** Latest version that is not yet active (processing or failed replacement). */
  pendingVersion: DocumentVersionDto | null;
  latestVersion: DocumentVersionDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetailDto extends DocumentDto {
  versions: DocumentVersionDto[];
}

export const listDocumentsQuery = paginationQuery.extend({
  status: documentStatus.optional(),
  search: z.string().trim().max(100).optional(),
});
export type ListDocumentsQuery = z.infer<typeof listDocumentsQuery>;

export interface DocumentStatsDto {
  total: number;
  ready: number;
  processing: number;
  failed: number;
  recent: DocumentDto[];
}

// ---------- Conversations ----------
export const createConversationBody = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  /** Empty / omitted = search all of the user's ready documents (like ChatGPT/Claude); otherwise only these. */
  documentIds: z.array(uuid).max(20).default([]),
});
export type CreateConversationBody = z.infer<typeof createConversationBody>;

export const sendMessageBody = z.object({
  content: z.string().trim().min(1).max(4000),
});
export type SendMessageBody = z.infer<typeof sendMessageBody>;

export interface CitationDto {
  /** "S1", "S2" … label as shown to the model; stable within one answer. */
  sourceId: string;
  documentId: string;
  documentName: string;
  versionNumber: number;
  page: number;
  snippet: string;
  /** False once the document was deleted (snippet is then redacted). */
  available: boolean;
}

export interface MessageDto {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  citations: CitationDto[];
  /** For assistant messages: false means the answer was "not found in documents". */
  answerable?: boolean;
  createdAt: string;
}

export interface ConversationDto {
  id: string;
  title: string;
  /** Empty means the conversation searches all of the user's documents. */
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetailDto extends ConversationDto {
  messages: MessageDto[];
}

export interface SendMessageResponse {
  userMessage: MessageDto;
  assistantMessage: MessageDto;
}

// ---------- Settings ----------
export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128),
});
export type ChangePasswordBody = z.infer<typeof changePasswordBody>;
