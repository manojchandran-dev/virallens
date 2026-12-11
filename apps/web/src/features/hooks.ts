"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ConversationDetailDto,
  ConversationDto,
  DocumentDetailDto,
  DocumentDto,
  DocumentStatsDto,
  LoginBody,
  Paginated,
  RegisterBody,
  SendMessageResponse,
  UserDto,
  ChangePasswordBody,
} from "@virallens/contracts";
import { api } from "@/lib/api";

export const keys = {
  me: ["me"] as const,
  documents: (p: object) => ["documents", p] as const,
  document: (id: string) => ["document", id] as const,
  stats: ["documents", "stats"] as const,
  conversations: ["conversations"] as const,
  conversation: (id: string) => ["conversation", id] as const,
};

const isActive = (s: string) => s === "UPLOADED" || s === "PROCESSING";
const hasActiveVersion = (d: DocumentDto) => isActive(d.status) || (d.pendingVersion ? isActive(d.pendingVersion.status) : false);

// ---------- auth
export const useMe = () =>
  useQuery({ queryKey: keys.me, queryFn: async () => (await api.get<{ data: UserDto }>("/auth/me")).data, retry: false, staleTime: 60_000 });

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (b: LoginBody) => (await api.post<{ data: UserDto }>("/auth/login", b)).data,
    onSuccess: (u) => qc.setQueryData(keys.me, u),
  });
}
export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (b: RegisterBody) => (await api.post<{ data: UserDto }>("/auth/register", b)).data,
    onSuccess: (u) => qc.setQueryData(keys.me, u),
  });
}
export function useLogout() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api.post("/auth/logout"), onSuccess: () => qc.clear() });
}
export function useChangePassword() {
  const qc = useQueryClient();
  // The server revokes every session (this one too), so drop all cached private data.
  return useMutation({ mutationFn: (b: ChangePasswordBody) => api.post("/auth/change-password", b), onSuccess: () => qc.clear() });
}

// ---------- documents
export function useDocuments(params: { page: number; pageSize: number; search?: string; status?: string }) {
  const qs = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) });
  if (params.search) qs.set("search", params.search);
  if (params.status) qs.set("status", params.status);
  return useQuery({
    queryKey: keys.documents(params),
    queryFn: () => api.get<Paginated<DocumentDto>>(`/documents?${qs}`),
    placeholderData: keepPreviousData,
    // Poll while anything is still being processed.
    refetchInterval: (q) => (q.state.data?.data.some(hasActiveVersion) ? 2000 : false),
  });
}

export const useDocumentStats = () =>
  useQuery({
    queryKey: keys.stats,
    queryFn: async () => (await api.get<{ data: DocumentStatsDto }>("/documents/stats")).data,
    refetchInterval: (q) => (q.state.data && q.state.data.processing > 0 ? 2000 : false),
  });

export const useDocument = (id: string) =>
  useQuery({
    queryKey: keys.document(id),
    queryFn: async () => (await api.get<{ data: DocumentDetailDto }>(`/documents/${id}`)).data,
    retry: false,
    refetchInterval: (q) => (q.state.data && hasActiveVersion(q.state.data) ? 2000 : false),
  });

export function useUploadDocument(documentId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return (await api.postForm<{ data: DocumentDto }>(documentId ? `/documents/${documentId}/versions` : "/documents", form)).data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["documents"] });
      if (documentId) await qc.invalidateQueries({ queryKey: keys.document(documentId) });
    },
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/documents/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["documents"] }),
  });
}

export function useRetryVersion(documentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => api.post(`/documents/${documentId}/versions/${versionId}/retry`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.document(documentId) }),
  });
}

// ---------- conversations
export const useConversations = () =>
  useQuery({ queryKey: keys.conversations, queryFn: () => api.get<Paginated<ConversationDto>>("/conversations?pageSize=50") });

export const useConversation = (id: string) =>
  useQuery({
    queryKey: keys.conversation(id),
    queryFn: async () => (await api.get<{ data: ConversationDetailDto }>(`/conversations/${id}`)).data,
    retry: false,
  });

export function useCreateConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (documentIds: string[]) => (await api.post<{ data: ConversationDto }>("/conversations", { documentIds })).data,
    onSuccess: (c) => {
      // Show the new chat in the sidebar immediately; the refetch below reconciles with the server.
      qc.setQueryData<Paginated<ConversationDto>>(keys.conversations, (old) => (old ? { ...old, data: [c, ...old.data.filter((x) => x.id !== c.id)] } : old));
      void qc.invalidateQueries({ queryKey: keys.conversations }); // background refresh; never block navigation on it
    },
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/conversations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations }),
  });
}

export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (content: string) => (await api.post<{ data: SendMessageResponse }>(`/conversations/${conversationId}/messages`, { content })).data,
    onSuccess: (r) => {
      // Put both messages into the cache right away so nothing flickers while the refetch runs.
      qc.setQueryData<ConversationDetailDto>(keys.conversation(conversationId), (old) => (old ? { ...old, messages: [...old.messages, r.userMessage, r.assistantMessage] } : old));
      void qc.invalidateQueries({ queryKey: keys.conversations }); // title may have changed; the conversation itself is already updated above
    },
  });
}
