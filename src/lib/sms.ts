import { prisma } from "@/lib/prisma";
import { logSmsAction } from "@/lib/audit-log";
import { getSmsProviderEnvLabel, isSmsEnabled, resolveSmsProvider, type SmsProviderName } from "@/lib/sms-config";
import { normalizePhMobile } from "@/lib/ph-mobile";

export type ReleaseSmsStatus = "FOR_RELEASE";

export interface ReleaseSmsPayload {
  applicationId: string;
  applicantId?: string | null;
  applicationNumber: string;
  applicantName: string;
  businessName: string;
  status: ReleaseSmsStatus;
  toPhone: string | null;
  releaseDate?: Date | string | null;
}

export interface SmsSendResult {
  attempted: boolean;
  sent: boolean;
  provider: SmsProviderName;
  reason?: string;
  providerMessageId?: string;
  toPhone: string | null;
}

export interface SmsProviderSendResult {
  ok: boolean;
  provider: SmsProviderName;
  reason?: string;
  providerMessageId?: string;
}

function shortName(fullName: string): string {
  const value = fullName.trim();
  if (!value) return "Applicant";
  return value.split(/\s+/)[0] ?? "Applicant";
}

function trimMessageForSms(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 480 ? `${clean.slice(0, 477)}...` : clean;
}

/** Pure SMS body builder for FOR_RELEASE permit/certificate notices (unit-testable). */
export function buildReleaseSmsMessage(input: {
  applicationNumber: string;
  releaseDate?: Date | string | null;
}): string {
  let dateStr = "today";
  if (input.releaseDate) {
    try {
      const d = new Date(input.releaseDate);
      if (!isNaN(d.getTime())) {
        dateStr = d.toLocaleString("en-PH", {
          timeZone: "Asia/Manila",
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      }
    } catch {}
  }

  return trimMessageForSms(
    `Your Application ${input.applicationNumber} has been approved and is ready for release. You can claim your permit/certificate starting ${dateStr} at the BPLO Office.`
  );
}

async function createSmsDeliveryLog(input: {
  applicationId: string;
  applicantId?: string | null;
  phoneNumber: string | null;
  provider: SmsProviderName;
  status: "SKIPPED" | "SENT" | "FAILED";
  messageBody: string;
  providerResponse?: string;
}) {
  try {
    await prisma.smsDeliveryLog.create({
      data: {
        applicationId: input.applicationId,
        applicantId: input.applicantId ?? null,
        phoneNumber: input.phoneNumber,
        provider: input.provider,
        status: input.status,
        messageBody: input.messageBody,
        providerResponse: input.providerResponse,
      },
    });
    await logSmsAction(
      null,
      "SMS_SYSTEM",
      input.applicantId,
      null,
      input.applicationId,
      input.status as "SKIPPED" | "SENT" | "FAILED",
      input.phoneNumber,
      input.provider,
      input.status,
      `SMS ${input.status.toLowerCase()}: ${input.provider}`,
      { providerResponse: input.providerResponse }
    );
  } catch (error) {
    console.error("[SMS] log failed", {
      applicationId: input.applicationId,
      provider: input.provider,
      status: input.status,
      reason: error instanceof Error ? error.message : "Unknown logging error",
    });
  }
}

async function sendViaTwilio(to: string, body: string): Promise<{ ok: boolean; sid?: string; reason?: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();

  if (!accountSid || !authToken || !from) {
    return { ok: false, reason: "Missing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER" };
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const form = new URLSearchParams();
  form.set("To", to);
  form.set("From", from);
  form.set("Body", body);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    });

    const json = (await response.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
    if (!response.ok) {
      return {
        ok: false,
        reason: json.message ? `${json.message}${json.code ? ` (code ${json.code})` : ""}` : `HTTP ${response.status}`,
      };
    }

    return { ok: true, sid: json.sid };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "Unknown Twilio error",
    };
  }
}

/**
 * Normalizes a Philippine mobile number for Semaphore API.
 * Semaphore requires 11 digits (09XXXXXXXXX) or national format (639XXXXXXXXX) without '+'.
 */
export function formatPhMobileForSemaphore(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("639") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("9") && digits.length === 10) {
    return `0${digits}`;
  }
  return digits || phone.trim();
}

/**
 * Extracts descriptive error messages from Semaphore responses.
 * Semaphore error payloads can be:
 * - Array of field errors: [{"senderName": "The senderName supplied is not valid"}]
 * - Array with message: [{"message": "..."}]
 * - Object with validation errors: {"number": ["The number format is invalid."]}
 * - Plain text string: "Too Many Attempts."
 */
export function extractSemaphoreErrorDetails(
  status: number,
  rawBody: string,
  json: unknown
): string {
  if (Array.isArray(json) && json.length > 0) {
    const errorMessages: string[] = [];
    for (const item of json) {
      if (typeof item === "string" && item.trim()) {
        errorMessages.push(item.trim());
      } else if (item && typeof item === "object") {
        if ("message" in item && typeof (item as any).message === "string" && (item as any).message.trim()) {
          errorMessages.push((item as any).message.trim());
        } else {
          for (const [key, val] of Object.entries(item)) {
            const valStr = Array.isArray(val) ? val.join("; ") : String(val);
            errorMessages.push(`${key}: ${valStr}`);
          }
        }
      }
    }
    if (errorMessages.length > 0) {
      return errorMessages.join(" | ");
    }
  }

  if (json && typeof json === "object" && !Array.isArray(json)) {
    const obj = json as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.error === "string" && obj.error.trim()) {
      return obj.error.trim();
    }
    const entries = Object.entries(obj);
    if (entries.length > 0) {
      return entries
        .map(([key, val]) => `${key}: ${Array.isArray(val) ? val.join("; ") : String(val)}`)
        .join(" | ");
    }
  }

  if (rawBody && rawBody.trim()) {
    const sanitized = rawBody.replace(/<[^>]*>?/gm, "").trim();
    if (sanitized.length > 0) {
      return sanitized.length > 300 ? `${sanitized.slice(0, 297)}...` : sanitized;
    }
  }

  return `HTTP ${status}`;
}

async function sendViaSemaphore(
  to: string,
  body: string
): Promise<{ ok: boolean; messageId?: string; reason?: string }> {
  const apiKey = process.env.SEMAPHORE_API_KEY?.trim();
  const sender = process.env.SEMAPHORE_SENDER_NAME?.trim();
  const baseUrl = process.env.SEMAPHORE_BASE_URL?.trim() || "https://api.semaphore.co/api/v4/messages";

  if (!apiKey) {
    return { ok: false, reason: "Missing SEMAPHORE_API_KEY" };
  }

  const formattedRecipient = formatPhMobileForSemaphore(to);

  const form = new URLSearchParams();
  form.set("apikey", apiKey);
  form.set("number", formattedRecipient);
  form.set("message", body);
  if (sender) {
    form.set("sendername", sender);
  }

  try {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form,
    });

    const rawBody = await response.text();
    let json: unknown = null;
    try {
      json = JSON.parse(rawBody);
    } catch {
      // Non-JSON response
    }

    if (!response.ok) {
      const reason = extractSemaphoreErrorDetails(response.status, rawBody, json);
      console.error("[SMS][Semaphore] Request failed:", {
        status: response.status,
        recipient: formattedRecipient,
        senderName: sender || "(none)",
        rawBody,
        reason,
      });
      return { ok: false, reason };
    }

    // Check if 200 response contains validation errors instead of message objects
    if (json && typeof json === "object" && !Array.isArray(json)) {
      const reason = extractSemaphoreErrorDetails(response.status, rawBody, json);
      console.error("[SMS][Semaphore] Validation error in 200 response:", {
        recipient: formattedRecipient,
        rawBody,
        reason,
      });
      return { ok: false, reason };
    }

    const firstMsg = Array.isArray(json) && json.length > 0 ? (json[0] as Record<string, unknown>) : null;
    const messageId = firstMsg?.message_id != null ? String(firstMsg.message_id) : undefined;

    if (!messageId && (!Array.isArray(json) || json.length === 0)) {
      const reason = extractSemaphoreErrorDetails(response.status, rawBody, json);
      console.error("[SMS][Semaphore] Missing message_id in response:", {
        recipient: formattedRecipient,
        rawBody,
        reason,
      });
      return { ok: false, reason };
    }

    console.info("[SMS][Semaphore] Message queued successfully:", {
      recipient: formattedRecipient,
      messageId,
      senderName: sender || "(default)",
    });

    return { ok: true, messageId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Semaphore error";
    console.error("[SMS][Semaphore] Network/transport error:", error);
    return {
      ok: false,
      reason: message,
    };
  }
}

/**
 * Sends an SMS via the configured provider.
 * Caller must gate with isSmsEnabled() before invoking when SMS should be optional.
 */
export async function sendTransactionalSms(to: string, body: string): Promise<SmsProviderSendResult> {
  const provider = resolveSmsProvider();

  if (provider === "none") {
    return {
      ok: false,
      provider: "none",
      reason: `Unsupported SMS_PROVIDER: ${getSmsProviderEnvLabel()}`,
    };
  }

  if (provider === "twilio") {
    const twilio = await sendViaTwilio(to, body);
    if (!twilio.ok) {
      return { ok: false, provider: "twilio", reason: twilio.reason };
    }
    return { ok: true, provider: "twilio", providerMessageId: twilio.sid };
  }

  const semaphore = await sendViaSemaphore(to, body);
  if (!semaphore.ok) {
    return { ok: false, provider: "semaphore", reason: semaphore.reason };
  }
  return { ok: true, provider: "semaphore", providerMessageId: semaphore.messageId };
}

export async function sendReleaseStatusSms(payload: ReleaseSmsPayload): Promise<SmsSendResult> {
  const normalizedPhone = normalizePhMobile(payload.toPhone);
  const phoneForLog = normalizedPhone ?? payload.toPhone?.trim() ?? null;
  const provider = resolveSmsProvider();
  const body = buildReleaseSmsMessage({
    applicationNumber: payload.applicationNumber,
    releaseDate: payload.releaseDate,
  });

  if (!isSmsEnabled()) {
    const reason = "SMS disabled (set SMS_ENABLED=true to enable)";
    console.warn("[SMS] skipped", {
      applicationId: payload.applicationId,
      applicationNumber: payload.applicationNumber,
      status: payload.status,
      reason,
    });
    await createSmsDeliveryLog({
      applicationId: payload.applicationId,
      applicantId: payload.applicantId,
      phoneNumber: phoneForLog,
      provider,
      status: "SKIPPED",
      messageBody: body,
      providerResponse: reason,
    });
    return { attempted: false, sent: false, provider: "none", reason, toPhone: normalizedPhone };
  }

  if (!normalizedPhone) {
    const reason = "Missing or invalid applicant mobile number";
    console.warn("[SMS] skipped", {
      applicationId: payload.applicationId,
      applicationNumber: payload.applicationNumber,
      status: payload.status,
      reason,
      rawPhone: payload.toPhone,
    });
    await createSmsDeliveryLog({
      applicationId: payload.applicationId,
      applicantId: payload.applicantId,
      phoneNumber: phoneForLog,
      provider,
      status: "SKIPPED",
      messageBody: body,
      providerResponse: reason,
    });
    return { attempted: false, sent: false, provider, reason, toPhone: null };
  }

  if (provider === "none") {
    const reason = `Unsupported SMS_PROVIDER: ${getSmsProviderEnvLabel()}`;
    console.warn("[SMS] skipped", {
      applicationId: payload.applicationId,
      applicationNumber: payload.applicationNumber,
      status: payload.status,
      reason,
    });
    await createSmsDeliveryLog({
      applicationId: payload.applicationId,
      applicantId: payload.applicantId,
      phoneNumber: phoneForLog,
      provider,
      status: "SKIPPED",
      messageBody: body,
      providerResponse: reason,
    });
    return { attempted: false, sent: false, provider: "none", reason, toPhone: normalizedPhone };
  }

  const delivery = await sendTransactionalSms(normalizedPhone, body);
  if (!delivery.ok) {
    console.error("[SMS] failed", {
      applicationId: payload.applicationId,
      applicationNumber: payload.applicationNumber,
      status: payload.status,
      provider: delivery.provider,
      toPhone: normalizedPhone,
      reason: delivery.reason,
    });
    await createSmsDeliveryLog({
      applicationId: payload.applicationId,
      applicantId: payload.applicantId,
      phoneNumber: normalizedPhone,
      provider: delivery.provider,
      status: "FAILED",
      messageBody: body,
      providerResponse: delivery.reason,
    });
    return {
      attempted: true,
      sent: false,
      provider: delivery.provider,
      reason: delivery.reason,
      toPhone: normalizedPhone,
    };
  }

  console.info("[SMS] sent", {
    applicationId: payload.applicationId,
    applicationNumber: payload.applicationNumber,
    status: payload.status,
    provider: delivery.provider,
    toPhone: normalizedPhone,
    providerMessageId: delivery.providerMessageId,
  });

  await createSmsDeliveryLog({
    applicationId: payload.applicationId,
    applicantId: payload.applicantId,
    phoneNumber: normalizedPhone,
    provider: delivery.provider,
    status: "SENT",
    messageBody: body,
    providerResponse: delivery.providerMessageId
      ? delivery.provider === "twilio"
        ? `Message SID: ${delivery.providerMessageId}`
        : `Message ID: ${delivery.providerMessageId}`
      : "Message sent",
  });

  return {
    attempted: true,
    sent: true,
    provider: delivery.provider,
    providerMessageId: delivery.providerMessageId,
    toPhone: normalizedPhone,
  };
}
