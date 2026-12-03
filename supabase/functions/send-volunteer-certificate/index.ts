import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : authorization.trim();
  if (!token) return reply({ error: "Нэвтрэх эрх шаардлагатай." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!url || !serviceKey) return reply({ error: "Серверийн Supabase тохиргоо дутуу байна." }, 503);
  if (!resendKey || !from) return reply({ error: "И-мэйл илгээх тохиргоо хийгдээгүй байна. RESEND_API_KEY болон RESEND_FROM_EMAIL тохируулна уу." }, 503);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return reply({ error: "Нэвтрэх эрх хүчингүй байна." }, 401);

  const { data: actor, error: actorError } = await admin
    .from("profiles")
    .select("role,membership_status")
    .eq("id", authData.user.id)
    .single();
  if (actorError || actor?.role !== "admin" || actor?.membership_status !== "approved") {
    return reply({ error: "Зөвхөн баталгаажсан админ батламж илгээх эрхтэй." }, 403);
  }

  let payload: { certificateId?: string; pdfBase64?: string };
  try {
    payload = await req.json();
  } catch {
    return reply({ error: "Хүсэлтийн өгөгдөл буруу байна." }, 400);
  }

  const certificateId = String(payload.certificateId || "");
  const rawPdf = String(payload.pdfBase64 || "");
  const pdfBase64 = rawPdf.startsWith("data:") ? (rawPdf.split(",")[1] || "") : rawPdf;
  if (!/^[0-9a-f-]{36}$/i.test(certificateId)) return reply({ error: "Батламжийн дугаар буруу байна." }, 400);
  if (!pdfBase64.startsWith("JVBERi0") || pdfBase64.length > 12_000_000 || !/^[A-Za-z0-9+/=]+$/.test(pdfBase64)) {
    return reply({ error: "PDF файл буруу эсвэл зөвшөөрөгдсөн хэмжээнээс их байна." }, 400);
  }

  const { data: certificate, error: certificateError } = await admin
    .from("volunteer_certificates")
    .select("id,user_id,level_name_snapshot,total_hours_snapshot,certificate_code,file_path,issued_at,email_sent_at,revoked_at")
    .eq("id", certificateId)
    .single();
  if (certificateError || !certificate) return reply({ error: "Батламж олдсонгүй." }, 404);
  if (certificate.revoked_at) return reply({ error: "Хүчингүй болгосон батламжийг илгээх боломжгүй." }, 409);

  const [{ data: profile }, { data: memberAuth, error: memberAuthError }] = await Promise.all([
    admin.from("profiles").select("full_name,member_code,membership_status").eq("id", certificate.user_id).single(),
    admin.auth.admin.getUserById(certificate.user_id),
  ]);
  if (!profile || profile.membership_status !== "approved" || memberAuthError || !memberAuth?.user?.email) {
    return reply({ error: "Гишүүний баталгаажсан бүртгэл эсвэл и-мэйл хаяг олдсонгүй." }, 404);
  }

  const binary = atob(pdfBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const filePath = certificate.user_id + "/" + certificate.certificate_code + ".pdf";
  const { error: uploadError } = await admin.storage
    .from("volunteer-certificates")
    .upload(filePath, bytes, { contentType: "application/pdf", upsert: true, cacheControl: "3600" });
  if (uploadError) return reply({ error: "Батламжийн PDF хадгалж чадсангүй: " + uploadError.message }, 502);

  const emailResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [memberAuth.user.email],
      subject: "[Хүчирхэг хөвгүүд] Таны сайн дурын ажлын батламж",
      text: "Сайн байна уу, " + (profile.full_name || "гишүүн") + ".\n\nТаны сайн дурын ажлын батламжийг хавсаргалаа. Батламжийн дугаар: " + certificate.certificate_code + ".\nБаталгаажсан нийт цаг: " + certificate.total_hours_snapshot + ".\n\nХүндэтгэсэн, Хүчирхэг хөвгүүд хөдөлгөөн.",
      attachments: [{ filename: certificate.certificate_code + ".pdf", content: pdfBase64 }],
    }),
  });
  const result = await emailResponse.json().catch(() => ({}));
  if (!emailResponse.ok) {
    await admin.from("volunteer_certificates").update({
      file_path: filePath,
      email_error: String(result.message || "Resend имэйл илгээхэд алдаа гарлаа.").slice(0, 1000),
    }).eq("id", certificate.id);
    return reply({ error: result.message || "И-мэйл илгээхэд алдаа гарлаа. PDF хадгалагдсан тул дахин илгээж болно.", saved: true }, 502);
  }

  const { error: updateError } = await admin.from("volunteer_certificates").update({
    file_path: filePath,
    email_sent_at: new Date().toISOString(),
    email_error: null,
  }).eq("id", certificate.id);
  if (updateError) {
    return reply({ error: "И-мэйл илгээгдсэн боловч илгээсэн төлөв хадгалагдсангүй. Админ шалгана уу.", emailId: result.id }, 502);
  }

  return reply({ ok: true, emailId: result.id, message: "Батламж PDF хэлбэрээр гишүүний и-мэйл рүү илгээгдлээ." });
});
