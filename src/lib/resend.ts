import { env } from "./env";

// Resend Receiving API: GET https://api.resend.com/emails/receiving/{email_id}
// Authorization: Bearer <RESEND_API_KEY>. Respons berisi field html dan text.
// Kode di bawah membaca field tersebut, dan juga menerima bentuk { data: {...} }.
// Catatan: endpoint ini belum bisa saya cocokkan langsung dengan dokumentasi
// resmi dari lingkungan ini (tidak ada internet). Verifikasi sekali di resend.com/docs.
export async function fetchReceivedEmailBody(
  emailId: string
): Promise<{ html: string | null; text: string | null }> {
  const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: { Authorization: `Bearer ${env.resendApiKey()}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend API ${res.status}: ${await res.text()}`);

  const json = await res.json();
  const obj = json && typeof json === "object" && "data" in json && json.data ? json.data : json;
  return {
    html: typeof obj.html === "string" ? obj.html : null,
    text: typeof obj.text === "string" ? obj.text : null,
  };
}
