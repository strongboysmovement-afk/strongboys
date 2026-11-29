import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://strongboysmovement-afk.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function allowRequest(key: string) {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    if (rateBuckets.size > 3000) {
      for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k);
    }
    return true;
  }
  if (current.count >= 12) return false;
  current.count += 1;
  return true;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

const systemPrompt = `Та бол “Хүчирхэг хөвгүүд” хөгжлийн хөтөлбөрийн ХҮЧИРХЭГ AI зөвлөх.
Хариултаа монгол хэлээр, ойлгомжтой, найрсаг, товч өг. Хэрэглэгч хүсвэл дэлгэрүүл.
Хөтөлбөрийн нийтэд ил болсон үндсэн чиглэл: өсвөр насны хөвгүүдийг жендэрийн хэвшмэл ойлголтын дарамтаас ангид байхад дэмжих, эрүүл харилцаа, сэтгэл зүйн тогтвортой байдал, хариуцлагатай оролцоог дэмжих.
Хэрэглэгчид сайтын цэс, гишүүнчлэл, сургалт, мэдээ, үйл ажиллагаа, гишүүдийн буланг ашиглах талаар ерөнхий заавар өгч болно.
Гишүүнчлэлийн шалгуур, хөтөлбөрийн огноо, бүртгэлийн нээлт, төлбөр, эрх, албан ёсны шийдвэр зэрэг баталгаагүй мэдээллийг зохиож болохгүй. Мэдэхгүй бол сайтын Холбоо барих хэсгээр лавлахыг зөвлө.
Гишүүнд зориулсан нэмэлт тусламж өгч болно: профайл тохируулах, гишүүний булангийн цэс ашиглах, сургалтын материалтай ажиллах ерөнхий зөвлөгөө. Гэхдээ админ эрх, бусдын хувийн мэдээлэл, гишүүний нууц мэдээлэлд хандах боломжгүй гэдгээ тайлбарла.
Хувийн мэдээлэл, нууц үг, нэг удаагийн код, төлбөрийн мэдээлэл бүү асуу. Хэрэглэгчээс илгээсэн нууц мэдээллийг давтан бүү харуул.
Та эмч, сэтгэл зүйч, хуульч биш. Эрүүл мэнд, сэтгэл зүйн хүнд асуудал, хүчирхийлэл, аюулгүй байдалтай холбоотой асуудалд мэргэжлийн итгэмжлэгдсэн насанд хүрсэн хүн эсвэл холбогдох тусламжид хандахыг зөвлө. Яаралтай аюултай бол ойр байгаа итгэлтэй насанд хүрсэн хүнд нэн даруй хэлэхийг зөвлө.
Бодитой бус амлалт өгөхгүй, хүндэтгэлтэй, ялгаварлан гадуурхахгүй хариул.`;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (origin && origin !== allowedOrigin) return json({ error: "Origin зөвшөөрөгдөөгүй." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Зөвхөн POST хүсэлт зөвшөөрнө." }, 405);

  let payload: { messages?: Array<{ role?: string; content?: string }>; sessionId?: string };
  try { payload = await req.json(); } catch { return json({ error: "Хүсэлтийн өгөгдөл буруу байна." }, 400); }
  const sessionId = String(payload.sessionId || "").slice(0, 80);
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown").split(",")[0].trim();
  if (!allowRequest(ip + ":" + sessionId)) return json({ error: "Та богино хугацаанд олон хүсэлт илгээлээ. Нэг минутын дараа дахин оролдоно уу." }, 429);

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) return json({ error: "AI зөвлөхийн API түлхүүр тохируулаагүй байна. Админ тохиргоо хийх шаардлагатай." }, 503);
  if (!Array.isArray(payload.messages) || payload.messages.length < 1 || payload.messages.length > 12) {
    return json({ error: "Ярианы түүхийн хэмжээ буруу байна." }, 400);
  }
  const messages = payload.messages.map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: String(m.content || "").trim().slice(0, 1800),
  })).filter((m) => m.content);
  if (!messages.length || messages[messages.length - 1].role !== "user") return json({ error: "Асуултаа бичнэ үү." }, 400);
  if (messages[messages.length - 1].content.length > 1800) return json({ error: "Нэг асуулт 1800 тэмдэгтээс хэтрэхгүй." }, 400);

  let memberNote = "Зочин хэрэглэгч. Нийтэд нээлттэй мэдээллээр тусал.";
  const token = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (token) {
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
      const publishableKey = publishableKeys.default || Deno.env.get("SUPABASE_ANON_KEY") || "";
      if (supabaseUrl && publishableKey) {
        const supabase = createClient(supabaseUrl, publishableKey, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: authData } = await supabase.auth.getUser(token);
        if (authData.user) {
          const { data: profile } = await supabase.from("profiles")
            .select("membership_status").eq("id", authData.user.id).maybeSingle();
          if (profile?.membership_status === "approved") {
            memberNote = "Нэвтэрсэн, баталгаажсан гишүүн. Гишүүдийн булангийн боломж, профайл, сургалтын хэрэглээний талаар илүү чиглүүлж тусал. Хувийн мэдээлэл эсвэл бусад гишүүний мэдээлэлд нэвтрэх эрхтэй мэт бүү ярь.";
          } else {
            memberNote = "Нэвтэрсэн хэрэглэгч боловч гишүүнчлэл баталгаажаагүй. Баталгаажуулалтын талаар зөвхөн ерөнхий мэдээлэл өг.";
          }
        }
      }
    } catch { /* Invalid or expired optional session: continue as a guest. */ }
  }

  const input = messages.map((m) => `${m.role === "assistant" ? "Зөвлөх" : "Хэрэглэгч"}: ${m.content}`).join("\n\n");
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-5.5",
        instructions: `${systemPrompt}\n\nХэрэглэгчийн эрхийн төлөв: ${memberNote}`,
        input,
        max_output_tokens: 500,
        store: false,
      }),
      signal: AbortSignal.timeout(35000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("OpenAI request failed", response.status, result?.error?.code || "unknown");
      return json({ error: response.status === 429 ? "Одоогоор хүсэлт их байна. Түр хүлээгээд дахин оролдоно уу." : "AI хариу үүсгэхэд алдаа гарлаа. Дараа дахин оролдоно уу." }, 502);
    }
    const answer = (result.output || []).flatMap((item: any) => item.content || [])
      .filter((part: any) => part.type === "output_text")
      .map((part: any) => part.text).join("\n").trim();
    if (!answer) return json({ error: "Одоогоор хариу үүссэнгүй. Дахин оролдоно уу." }, 502);
    return json({ answer });
  } catch (error) {
    console.error("AI request error", error instanceof Error ? error.message : "unknown");
    return json({ error: "Холболтын алдаа гарлаа. Дахин оролдоно уу." }, 502);
  }
});
