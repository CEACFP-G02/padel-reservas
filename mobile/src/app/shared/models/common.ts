/** `YYYY-MM-DD` */
export type IsoDate = string;

/** `HH:mm` */
export type IsoTime = string;

/** `YYYY-MM-DDTHH:mm:ssZ` */
export type IsoTimestamp = string;

/** Uniform error body (docs/api.md#conventions). */
export interface ApiError {
  timestamp: IsoTimestamp;
  status: number;
  error: string;
  message: string;
  path: string;
  /** Per-field messages of a validation `400`. */
  fieldErrors?: Record<string, string>;
}

/** Paginated list response (docs/api.md#conventions). */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageRequest {
  page?: number;
  size?: number;
  /** `field,asc` | `field,desc` */
  sort?: string;
}
