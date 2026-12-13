export interface MemoryFactInput { id: string; text: string; topics: readonly string[]; source?: string; expiresAt?: number | null }
export interface MemoryFact extends MemoryFactInput { source: string; expiresAt: number | null; revision: number; reviewed: boolean; expired: boolean }
export interface MemoryScope {
  stage(fact: MemoryFactInput, expectedRevision?: number): Readonly<{ id: string; revision: number; reviewed: false }>;
  approve(id: string, expectedRevision: number): Readonly<{ id: string; revision: number; reviewed: true }>;
  remove(id: string, expectedRevision: number): Readonly<{ id: string; revision: number; deleted: true }>;
  search(query: string, limit?: number): Readonly<{ id: string; revision: number; text: string; sourceContentTrusted: false }>[];
  snapshot(): readonly Readonly<MemoryFact>[];
  stats(): Readonly<{ storedIds: number; maximumIds: number; persistent: false; externalRequests: false }>;
}
export function createMemoryScope(options?: { maxEntries?: number; clock?: () => number }): MemoryScope;
