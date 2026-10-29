export class ValidationError extends Error { reason: string; field: string }
export function courseIdentity(value: unknown): { id: string; url: string }
export function safeReason(value: unknown): string
export function safeField(value: unknown): string
