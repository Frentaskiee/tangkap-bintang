interface Env {
  DB: D1Database;
}

interface ScoreBody {
  name?: unknown;
  score?: unknown;
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/scores" && request.method === "GET") {
      const { results } = await env.DB
        .prepare("SELECT name, score FROM scores ORDER BY score DESC, id ASC LIMIT 10")
        .all();
      return json(results);
    }

    if (url.pathname === "/api/scores" && request.method === "POST") {
      let body: ScoreBody;
      try {
        body = await request.json<ScoreBody>();
      } catch {
        return json({ error: "JSON tidak valid" }, 400);
      }

      const name = typeof body.name === "string" ? body.name.trim().slice(0, 12) : "";
      const score = typeof body.score === "number" ? Math.floor(body.score) : -1;

      if (name.length === 0 || score < 0 || score > 100000) {
        return json({ error: "Data tidak valid" }, 400);
      }

      await env.DB
        .prepare("INSERT INTO scores (name, score) VALUES (?1, ?2)")
        .bind(name, score)
        .run();
      return json({ ok: true }, 201);
    }

    return json({ error: "Tidak ditemukan" }, 404);
  },
};