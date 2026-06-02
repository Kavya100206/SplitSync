import { api } from './client';
import type { GroupSummary, GroupDetail, InviteLink } from '../types';

export async function listGroups(): Promise<GroupSummary[]> {
  const { data } = await api.get<GroupSummary[]>('/groups');
  return data;
}

export async function createGroup(name: string): Promise<GroupSummary> {
  const { data } = await api.post<GroupSummary>('/groups', { name });
  return data;
}

export async function getGroup(id: string): Promise<GroupDetail> {
  const { data } = await api.get<GroupDetail>(`/groups/${id}`);
  return data;
}

export async function addMember(groupId: string, email: string): Promise<GroupDetail> {
  const { data } = await api.post<GroupDetail>(`/groups/${groupId}/members`, { email });
  return data;
}

export async function removeMember(groupId: string, userId: string): Promise<void> {
  await api.delete(`/groups/${groupId}/members/${userId}`);
}

export async function createInvite(groupId: string): Promise<InviteLink> {
  const { data } = await api.post<InviteLink>(`/groups/${groupId}/invites`);
  return data;
}

export async function acceptInvite(token: string): Promise<GroupDetail> {
  const { data } = await api.post<{ group: GroupDetail }>(`/invites/${token}/accept`);
  return data.group;
}
