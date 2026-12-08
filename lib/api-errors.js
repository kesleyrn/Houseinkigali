export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200) {
  return Response.json(data, { status });
}

export function handleApiError(error) {
  if (error instanceof ApiError) {
    return json({ error: error.message }, error.status);
  }

  console.error("API request failed:", error);
  return json({ error: "An unexpected server error occurred." }, 500);
}
