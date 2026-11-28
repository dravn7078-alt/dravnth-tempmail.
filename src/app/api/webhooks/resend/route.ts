
import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { verifyResendWebhook } from "@/lib/webhook-verify";
import { fetchReceivedEmailBody } from "@/lib/resend";

export const runtime = "nodejs";

type ResendEvent = {
  type: string;
  data: {
    email_id: string;
    from?: string;
    to?: string[];
    subject?: string;
  };
};

function extractAddress(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match ? match[1] : value).trim().toLowerCase();
}

export async function POST(req: Request) {
  const webhookId = req.headers.get("svix-id") ?? "unknown";
  const raw = await req.text();

  let event: ResendEvent;

  try {
    event = verifyResendWebhook(raw, req.headers) as ResendEvent;
  } catch (err) {
    console.error("[DRAVNTH WEBHOOK SIGNATURE ERROR]", {
      webhookId,
      message: err instanceof Error ? err.message : String(err),
    });

    return NextResponse.json(
      { error: "Signature tidak valid" },
      { status: 400 }
    );
  }

  if (event.type !== "email.received") {
    return NextResponse.json({ ignored: true });
  }

  if (!event.data?.email_id) {
    console.error("[DRAVNTH WEBHOOK INVALID EVENT]", {
      webhookId,
      hasData: !!event.data,
    });

    return NextResponse.json(
      { error: "Email ID tidak ditemukan" },
      { status: 400 }
    );
  }

  try {
    const supabase = getSupabase();

    const recipients = [
      ...new Set((event.data.to ?? []).map(extractAddress)),
    ];

    console.info("[DRAVNTH WEBHOOK RECEIVED]", {
      webhookId,
      emailId: event.data.email_id,
      recipientCount: recipients.length,
    });

    if (recipients.length === 0) {
      return NextResponse.json({
        stored: 0,
        reason: "no_recipient",
      });
    }

    const { data: inboxes, error: inboxError } = await supabase
      .from("temporary_inboxes")
      .select("id, address, expires_at")
      .in("address", recipients)
      .eq("status", "active");

    if (inboxError) {
      console.error("[DRAVNTH WEBHOOK INBOX QUERY ERROR]", {
        code: inboxError.code,
        message: inboxError.message,
        details: inboxError.details,
        hint: inboxError.hint,
      });

      return NextResponse.json(
        { error: "Gagal mencari inbox" },
        { status: 500 }
      );
    }

    const targets = (inboxes ?? []).filter(
      (inbox) => new Date(inbox.expires_at).getTime() > Date.now()
    );

    console.info("[DRAVNTH WEBHOOK MATCH]", {
      recipientCount: recipients.length,
      matchedInboxCount: targets.length,
    });

    if (targets.length === 0) {
      return NextResponse.json({
        stored: 0,
        reason: "no_active_inbox",
      });
    }

    let body: { html: string | null; text: string | null } = {
      html: null,
      text: null,
    };

    let bodyFetched = false;

    try {
      body = await fetchReceivedEmailBody(event.data.email_id);
      bodyFetched = true;
    } catch (err) {
      console.error("[DRAVNTH WEBHOOK BODY ERROR]", {
        emailId: event.data.email_id,
        message: err instanceof Error ? err.message : String(err),
      });
    }

    const rows = targets.map((inbox) => ({
      inbox_id: inbox.id,
      resend_email_id: event.data.email_id,
      sender: event.data.from ?? null,
      recipient: inbox.address,
      subject: event.data.subject ?? null,
      html_body: body.html,
      text_body: body.text,
      body_fetched: bodyFetched,
    }));

    const { data: saved, error: saveError } = await supabase
      .from("received_emails")
      .upsert(rows, {
        onConflict: "inbox_id,resend_email_id",
        ignoreDuplicates: true,
      })
      .select("id");

    if (saveError) {
      console.error("[DRAVNTH WEBHOOK SAVE ERROR]", {
        code: saveError.code,
        message: saveError.message,
        details: saveError.details,
        hint: saveError.hint,
        rowCount: rows.length,
        webhookId,
      });

      return NextResponse.json(
        { error: "Gagal menyimpan" },
        { status: 500 }
      );
    }

    console.info("[DRAVNTH WEBHOOK SAVED]", {
      webhookId,
      stored: saved?.length ?? 0,
      recipients: targets.length,
      bodyFetched,
    });

    return NextResponse.json({
      stored: saved?.length ?? 0,
      recipients: targets.length,
    });
  } catch (err) {
    console.error("[DRAVNTH WEBHOOK FATAL ERROR]", {
      webhookId,
      message: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });

    return NextResponse.json(
      { error: "Webhook gagal diproses" },
      { status: 500 }
    );
  }
}
