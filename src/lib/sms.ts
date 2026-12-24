// Server-side SMS helper (used by server actions).

type SendSmsInput = {
  to: string;
  message: string;
};

type SendSmsResult = {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  provider?: string;
};

/**
 * Sends an SMS using a configurable HTTP gateway.
 *
 * Configuration (env):
 * - SMS_WEBHOOK_URL: URL that accepts the SMS request (required to send).
 * - SMS_WEBHOOK_AUTH: optional value for the Authorization header.
 * - SMS_FROM: optional sender name/number passed to the gateway.
 * - SMS_WEBHOOK_METHOD: "POST" (default, JSON body) or "GET" (query params).
 *
 * POST (default) sends JSON: { to, message, from }.
 * GET sends query params: to, message, from.
 * The gateway should return a 2xx status on success.
 *
 * If no gateway is configured, the message is logged and the send is skipped
 * (so check-in still succeeds).
 */
export async function sendSms(input: SendSmsInput): Promise<SendSmsResult> {
  const to = normalizePhone(input.to);
  const message = input.message.trim();

  if (!to) {
    return { ok: false, error: "Missing guest phone number." };
  }
  if (!message) {
    return { ok: false, error: "Missing SMS message." };
  }

  const url = process.env.SMS_WEBHOOK_URL?.trim();
  const auth = process.env.SMS_WEBHOOK_AUTH?.trim();
  const from = process.env.SMS_FROM?.trim() || undefined;
  const method = (process.env.SMS_WEBHOOK_METHOD?.trim().toUpperCase() === "GET" ? "GET" : "POST") as
    | "GET"
    | "POST";

  if (!url) {
    console.warn(
      "[sms] SMS_WEBHOOK_URL is not configured. Welcome SMS was not sent.",
      { to, message }
    );
    return {
      ok: false,
      skipped: true,
      error:
        "SMS is not configured (set SMS_WEBHOOK_URL). Message was not sent.",
    };
  }

  try {
    let response: Response;
    if (method === "GET") {
      const endpoint = new URL(url);
      endpoint.searchParams.set("to", to);
      endpoint.searchParams.set("message", message);
      if (from) endpoint.searchParams.set("from", from);
      response = await fetch(endpoint.toString(), {
        method: "GET",
        headers: {
          ...(auth ? { Authorization: auth } : {}),
        },
        cache: "no-store",
      });
    } else {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(auth ? { Authorization: auth } : {}),
        },
        body: JSON.stringify({ to, message, ...(from ? { from } : {}) }),
        cache: "no-store",
      });
    }

    if (!response.ok) {
      const body = await safeReadBody(response);
      console.error("[sms] SMS gateway returned an error.", {
        status: response.status,
        body,
        to,
      });
      return {
        ok: false,
        provider: "webhook",
        error: `SMS gateway error (${response.status})${body ? `: ${body}` : ""}`,
      };
    }

    return { ok: true, provider: "webhook" };
  } catch (error) {
    console.error("[sms] Failed to send SMS.", error);
    return {
      ok: false,
      provider: "webhook",
      error: error instanceof Error ? error.message : "Failed to send SMS.",
    };
  }
}

function normalizePhone(phone: string): string {
  // Keep leading + and digits; strip spaces/dashes/parentheses.
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

async function safeReadBody(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 300);
  } catch {
    return "";
  }
}
