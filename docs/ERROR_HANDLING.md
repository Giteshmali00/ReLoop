# Error Handling Standard — ReLoop

## Response Format
All error responses are emitted by centralized Express error middleware (`server/middlewares/errorHandler.ts`) using a consistent JSON contract:

```json
{
  "success": false,
  "message": "Human-readable error description",
  "code": "VALIDATION_ERROR",
  "errors": [
    { "field": "email", "message": "Please enter a valid email address." }
  ],
  "error": "Human-readable error description",
  "requestId": "req-uuid"
}
```

- `message`, `code`, `success`, `errors` satisfy the Master Prompt API error standard.
- `error` mirrors `message` so existing `src/services/api.ts` callers work seamlessly.
- `requestId` enables tracing against structured server logs without exposing internal diagnostics.

## Standard Error Codes & HTTP Status Mapping
- `400 Bad Request` (`VALIDATION_ERROR`, `BAD_REQUEST`): Invalid input schema, malformed IDs, invalid file type/dimensions.
- `401 Unauthorized` (`UNAUTHORIZED`, `INVALID_CREDENTIALS`): Missing/expired session or invalid login credentials.
- `403 Forbidden` (`FORBIDDEN`, `ACCOUNT_BLOCKED`, `VERIFICATION_REQUIRED`, `CSRF_INVALID`, `TENANT_MISMATCH`): Insufficient role, unverified student attempting write, blocked account, or CSRF failure.
- `404 Not Found` (`NOT_FOUND`): Entity missing or intentionally hidden to prevent state probing (e.g., pending/removed listing for non-owner).
- `409 Conflict` (`CONFLICT`, `DUPLICATE_EMAIL`, `ALREADY_PENDING`, `ALREADY_DECIDED`, `LISTING_UNAVAILABLE`, `DUPLICATE_REQUEST`, `INVALID_STATE`): Concurrency race loss, duplicate entity, or invalid state machine transition.
- `413 Payload Too Large` (`PAYLOAD_TOO_LARGE`): Request body exceeds configured limit.
- `429 Too Many Requests` (`RATE_LIMITED`): Login throttling or API rate limit exceeded.
- `500 Internal Server Error` (`INTERNAL_ERROR`): Unexpected server error (generic message + `requestId`; stack trace logged server-side only).
