import type {
  AdminUserDetail,
  ApiErrorCode,
  ExamAttempt,
  Question,
  QuizResult,
  Role,
  UserState,
} from '../../shared/types';
import type { Person, Stats, StatsRole } from '../../shared/stats';

export type State = UserState & { publicUrl: string | null };

export class ApiFailure extends Error {
  constructor(readonly code: ApiErrorCode) {
    super(code);
  }
}

export const errorCode = (e: unknown): ApiErrorCode => (e instanceof ApiFailure ? e.code : 'server_error');

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiFailure('network');
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const code = (data as { error?: ApiErrorCode } | null)?.error;
    // 502/503/504 отдаёт прокси, когда сам сервер недоступен
    throw new ApiFailure(code ?? (res.status >= 502 ? 'network' : 'server_error'));
  }
  return data as T;
}

export interface Verification {
  number: string;
  role: Role;
  fullName: string;
  percent: number;
  issuedAt: string;
}

export const api = {
  me: () => request<State>('GET', '/me'),
  register: (body: { login: string; password: string; fullName: string; role: Role }) =>
    request<State>('POST', '/auth/register', body),
  login: (body: { login: string; password: string }) => request<State>('POST', '/auth/login', body),
  logout: () => request<{ ok: true }>('POST', '/auth/logout'),
  updateMe: (body: { fullName?: string; role?: Role }) => request<State>('PATCH', '/me', body),
  changePassword: (body: { current: string; next: string }) => request<State>('POST', '/me/password', body),
  adminStats: (filter: { from: string; to: string; role: StatsRole }) =>
    request<Stats>('GET', `/admin/stats?${new URLSearchParams(filter)}`),
  adminPeople: (filter: { from: string; to: string; role: StatsRole }) =>
    request<Person[]>('GET', `/admin/people?${new URLSearchParams(filter)}`),
  adminUser: (id: string) => request<AdminUserDetail>('GET', `/admin/users/${encodeURIComponent(id)}`),
  adminResetPassword: (id: string) => request<{ password: string }>('POST', `/admin/users/${encodeURIComponent(id)}/password`),
  quiz: (role: Role, lessonId: string) => request<Question[]>('GET', `/lessons/${role}/${lessonId}/quiz`),
  checkQuiz: (role: Role, lessonId: string, answers: Record<string, string>) =>
    request<{ result: QuizResult; state: State }>('POST', `/lessons/${role}/${lessonId}/quiz`, { answers }),
  startExam: (role: Role) => request<ExamAttempt>('POST', `/exam/${role}/start`),
  attempt: (id: string) => request<ExamAttempt>('GET', `/exam/attempts/${encodeURIComponent(id)}`),
  saveAttempt: (id: string, answers: Record<string, string>, current: number) =>
    request<ExamAttempt>('PATCH', `/exam/attempts/${id}`, { answers, current }),
  submitAttempt: (id: string, answers: Record<string, string>) =>
    request<{ attempt: ExamAttempt; state: State }>('POST', `/exam/attempts/${id}/submit`, { answers }),
  verify: (number: string) => request<Verification>('GET', `/verify/${encodeURIComponent(number)}`),
};
