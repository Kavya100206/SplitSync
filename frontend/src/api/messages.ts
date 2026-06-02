import { api } from './client';
import type { Message } from '../types';

export async function getMessages(expenseId: string, limit = 50): Promise<Message[]> {
  const { data } = await api.get<Message[]>(`/expenses/${expenseId}/messages`, {
    params: { limit },
  });
  return data;
}
