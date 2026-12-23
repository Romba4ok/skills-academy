import type { ApiErrorCode } from '../shared/types';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  bad_request: 400,
  bad_credentials: 401,
  login_taken: 409,
  name_required: 400,
  weak_password: 400,
  bad_login: 400,
  too_many_requests: 429,
  forbidden: 403,
  wrong_password: 400,
  same_password: 400,
  locked: 403,
  exam_locked: 403,
  exam_finished: 409,
  phone_invalid: 400,
  enrollment_closed: 409,
  file_too_large: 413,
  file_type: 415,
  too_many_files: 409,
  too_many_items: 409,
  has_students: 409,
  confirm_mismatch: 400,
  bad_url: 400,
  not_found: 404,
  server_error: 500,
  network: 503,
};

export class ApiError extends Error {
  readonly status: number;
  constructor(readonly code: ApiErrorCode) {
    super(code);
    this.status = STATUS[code];
  }
}
