import { api } from './client';
import type { Balances, Settlement, SettlementInput } from '../types';

export async function getBalances(groupId: string): Promise<Balances> {
  const { data } = await api.get<Balances>(`/groups/${groupId}/balances`);
  return data;
}

export async function listSettlements(groupId: string): Promise<Settlement[]> {
  const { data } = await api.get<Settlement[]>(`/groups/${groupId}/settlements`);
  return data;
}

export async function createSettlement(groupId: string, input: SettlementInput): Promise<Settlement> {
  const { data } = await api.post<Settlement>(`/groups/${groupId}/settlements`, input);
  return data;
}
