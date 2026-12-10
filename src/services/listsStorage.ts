import type { CustomList } from '../types/media';
import { getActiveStorageUserId, getScopedStorageKey } from './storage';

export function loadCustomLists(): CustomList[] {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('lists'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomList[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomLists(lists: CustomList[]): void {
  if (!getActiveStorageUserId()) return;
  try {
    localStorage.setItem(getScopedStorageKey('lists'), JSON.stringify(lists));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTopFourIds(): string[] {
  try {
    const raw = localStorage.getItem(getScopedStorageKey('top4'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]).slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function saveTopFourIds(ids: string[]): void {
  if (!getActiveStorageUserId()) return;
  try {
    localStorage.setItem(getScopedStorageKey('top4'), JSON.stringify(ids.slice(0, 4)));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCustomList(
  name: string,
  emoji: string,
  ranked: boolean,
  description?: string,
): CustomList {
  const now = new Date().toISOString();
  return {
    id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    description: description?.trim() || undefined,
    emoji: emoji || '🎬',
    ranked,
    itemIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function toggleItemInList(lists: CustomList[], listId: string, entryId: string): CustomList[] {
  const now = new Date().toISOString();
  return lists.map((list) => {
    if (list.id !== listId) return list;
    const exists = list.itemIds.includes(entryId);
    const nextIds = exists
      ? list.itemIds.filter((id) => id !== entryId)
      : [...list.itemIds, entryId];
    return { ...list, itemIds: nextIds, updatedAt: now };
  });
}

export function moveItemInList(
  lists: CustomList[],
  listId: string,
  entryId: string,
  delta: -1 | 1,
): CustomList[] {
  const now = new Date().toISOString();
  return lists.map((list) => {
    if (list.id !== listId) return list;
    const idx = list.itemIds.indexOf(entryId);
    if (idx < 0) return list;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= list.itemIds.length) return list;
    const copy = [...list.itemIds];
    [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
    return { ...list, itemIds: copy, updatedAt: now };
  });
}

export function removeEntryFromAllLists(lists: CustomList[], entryId: string): CustomList[] {
  let changed = false;
  const next = lists.map((list) => {
    if (!list.itemIds.includes(entryId)) return list;
    changed = true;
    return {
      ...list,
      itemIds: list.itemIds.filter((id) => id !== entryId),
      updatedAt: new Date().toISOString(),
    };
  });
  return changed ? next : lists;
}

export function toggleTopFour(topFourIds: string[], entryId: string): string[] {
  if (topFourIds.includes(entryId)) {
    return topFourIds.filter((id) => id !== entryId);
  }
  if (topFourIds.length >= 4) {
    return [...topFourIds.slice(0, 3), entryId];
  }
  return [...topFourIds, entryId];
}
