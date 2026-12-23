import type {
  AdminCompetency,
  AdminCompetencyStudent,
  AdminUserDetail,
  ApiErrorCode,
  Competency,
  PublicCompetency,
  CompetencyEvent,
  CompetencyLink,
  PublicCompetencyDetail,
  CompetencyDetail,
  CompetencyFile,
  FileKind,
  ExamAttempt,
  ExpertCandidate,
  ExpertPanel,
  L,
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

async function upload(path: string, file: File, meta: { year: string; kind: FileKind; description: string }): Promise<CompetencyFile> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-sa-upload': '1',
        'x-file-name': encodeURIComponent(file.name),
        'x-file-year': meta.year,
        'x-file-kind': meta.kind,
        'x-file-description': encodeURIComponent(meta.description),
      },
      body: file,
    });
  } catch {
    throw new ApiFailure('network');
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    throw new ApiFailure((data as { error?: ApiErrorCode } | null)?.error ?? (res.status >= 502 ? 'network' : 'server_error'));
  }
  return data as CompetencyFile;
}

export const fileUrl = (competencyId: string, fileId: string) => `/api/competencies/${competencyId}/files/${fileId}`;
/** Адрес для показа фото на странице (а не скачивания). */
export const photoUrl = (competencyId: string, fileId: string) => `${fileUrl(competencyId, fileId)}?inline=1`;

export interface CompetencyFields {
  sector: string;
  name: L;
  short: L;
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
  register: (body: { login: string; password: string; fullName: string; role: Role; phone?: string }) =>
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
  adminDeleteCompetency: (id: string, confirm: string) => request<{ ok: true }>('DELETE', `/admin/competencies/${encodeURIComponent(id)}`, { confirm }),
  adminDeleteUser: (id: string, confirm: string) => request<{ ok: true }>('DELETE', `/admin/users/${encodeURIComponent(id)}`, { confirm }),
  adminChangeRole: (id: string, role: Role) => request<AdminUserDetail>('PATCH', `/admin/users/${encodeURIComponent(id)}/role`, { role }),
  adminSetCompetency: (id: string, competencyId: string, phone: string) =>
    request<AdminUserDetail>('PUT', `/admin/users/${encodeURIComponent(id)}/competency`, { competencyId, phone }),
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
  publicCompetencies: () => request<PublicCompetency[]>('GET', '/public/competencies'),
  expertAddEvent: (id: string, body: { day?: string; weekdays?: number[]; time?: { from: string; to: string | null } | null; title: L }) => request<CompetencyEvent>('POST', `/expert/competencies/${encodeURIComponent(id)}/events`, body),
  expertDeleteEvent: (id: string, eventId: string) => request<{ ok: true }>('DELETE', `/expert/competencies/${encodeURIComponent(id)}/events/${encodeURIComponent(eventId)}`),
  expertAddLink: (id: string, body: { title: string; url: string; description: string }) =>
    request<CompetencyLink>('POST', `/expert/competencies/${encodeURIComponent(id)}/links`, body),
  expertDeleteLink: (id: string, linkId: string) => request<{ ok: true }>('DELETE', `/expert/competencies/${encodeURIComponent(id)}/links/${encodeURIComponent(linkId)}`),
  publicCompetency: (id: string) => request<PublicCompetencyDetail>('GET', `/public/competencies/${encodeURIComponent(id)}`),
  competencies: () => request<Competency[]>('GET', '/competencies'),
  competency: (id: string) => request<CompetencyDetail>('GET', `/competencies/${encodeURIComponent(id)}`),
  // телефон берётся из профиля; передаётся, только если его ещё нет
  chooseCompetency: (competencyId: string, phone?: string) => request<State>('PUT', '/me/competency', { competencyId, phone }),
  deleteMe: (password: string) => request<{ ok: true }>('DELETE', '/me', { password }),
  updatePhone: (phone: string) => request<State>('PUT', '/me/phone', { phone }),
  expertPanel: (id: string) => request<ExpertPanel>('GET', `/expert/competencies/${encodeURIComponent(id)}`),
  expertSave: (id: string, body: { short: L; intro: L }) => request<Competency>('PUT', `/expert/competencies/${encodeURIComponent(id)}`, body),
  expertUpload: (id: string, file: File, meta: { year: string; kind: FileKind; description: string }) =>
    upload(`/expert/competencies/${encodeURIComponent(id)}/files`, file, meta),
  expertDeleteFile: (id: string, fileId: string) =>
    request<{ ok: true }>('DELETE', `/expert/competencies/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`),
  adminCompetencies: () => request<AdminCompetency[]>('GET', '/admin/competencies'),
  adminExperts: () => request<ExpertCandidate[]>('GET', '/admin/experts'),
  adminCreateCompetency: (body: CompetencyFields) => request<AdminCompetency>('POST', '/admin/competencies', body),
  adminUpdateCompetency: (id: string, body: Partial<CompetencyFields> & { enrollmentOpen?: boolean; archived?: boolean }) =>
    request<AdminCompetency>('PATCH', `/admin/competencies/${encodeURIComponent(id)}`, body),
  adminCompetencyStudents: (id: string) =>
    request<AdminCompetencyStudent[]>('GET', `/admin/competencies/${encodeURIComponent(id)}/students`),
  adminAssignExpert: (id: string, userId: string) =>
    request<AdminCompetency>('PUT', `/admin/competencies/${encodeURIComponent(id)}/experts/${encodeURIComponent(userId)}`),
  adminUnassignExpert: (id: string, userId: string) =>
    request<AdminCompetency>('DELETE', `/admin/competencies/${encodeURIComponent(id)}/experts/${encodeURIComponent(userId)}`),
  verify: (number: string) => request<Verification>('GET', `/verify/${encodeURIComponent(number)}`),
};
