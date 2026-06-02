import { api } from './client';
import type { ExpenseDetail, ExpenseInput } from '../types';

export async function listExpenses(groupId: string): Promise<ExpenseDetail[]> {
  const { data } = await api.get<ExpenseDetail[]>(`/groups/${groupId}/expenses`);
  return data;
}

export async function createExpense(groupId: string, input: ExpenseInput): Promise<ExpenseDetail> {
  const { data } = await api.post<ExpenseDetail>(`/groups/${groupId}/expenses`, input);
  return data;
}

export async function getExpense(id: string): Promise<ExpenseDetail> {
  const { data } = await api.get<ExpenseDetail>(`/expenses/${id}`);
  return data;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<ExpenseDetail> {
  const { data } = await api.put<ExpenseDetail>(`/expenses/${id}`, input);
  return data;
}

export async function deleteExpense(id: string): Promise<void> {
  await api.delete(`/expenses/${id}`);
}
