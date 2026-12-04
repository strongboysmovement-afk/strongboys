/**
 * Strong Boys branded article-share gateway.
 * Deploy as a Cloudflare Worker and attach the Custom Domain:
 * share.strongboys.mn
 */
const NEWS_SHARE_ENDPOINT =
  "https://abfqilamcajzdlamrrfs.supabase.co/functions/v1/news-share";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { "Allow": "GET, HEAD", "X-Content-Type-Options": "nosniff" },
      });
    }

    const incoming = new URL(request.url);
    const id = incoming.searchParams.get("id") || "";

    if (!UUID_RE.test(id)) {
      return new Response("Мэдээний холбоос буруу байна.", {
        status: 400,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const upstream = new URL(NEWS_SHARE_ENDPOINT);
    upstream.searchParams.set("id", id);

    // Forward the visitor's User-Agent so the existing Supabase function
    // can return crawler metadata or redirect ordinary visitors to the article.
    const headers = new Headers();
    const userAgent = request.headers.get("user-agent");
    if (userAgent) headers.set("user-agent", userAgent);
    const accept = request.headers.get("accept");
    if (accept) headers.set("accept", accept);
    const language = request.headers.get("accept-language");
    if (language) headers.set("accept-language", language);

    try {
      const upstreamResponse = await fetch(upstream.toString(), {
        method: request.method,
        headers,
        redirect: "manual",
      });

      const responseHeaders = new Headers(upstreamResponse.headers);
      responseHeaders.set("X-Content-Type-Options", "nosniff");
      responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
      responseHeaders.set("Cache-Control", "public, max-age=300, s-maxage=300");

      return new Response(request.method === "HEAD" ? null : upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers: responseHeaders,
      });
    } catch {
      return new Response("Мэдээг түр хугацаанд нээх боломжгүй байна. Дахин оролдоно уу.", {
        status: 502,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
  },
};
