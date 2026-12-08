import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { topic, subjectName, difficulty = "sedang" } = await req.json();
    const cleanTopic = String(topic ?? "").trim();
    const cleanSubject = String(subjectName ?? "Umum").trim();

    if (!cleanTopic) {
      return new Response(
        JSON.stringify({ error: "Topik atau materi wajib diisi." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          mode: "fallback",
          message: "GEMINI_API_KEY belum diatur di Supabase Secrets; menampilkan draf terstruktur siap sunting.",
          draft: {
            question: `[Draf ${cleanSubject} · ${difficulty}] Manakah pernyataan yang paling tepat mengenai ${cleanTopic}?`,
            options: {
              A: `Konsep utama ${cleanTopic} berlaku sesuai prinsip dasar ${cleanSubject}.`,
              B: `${cleanTopic} tidak memiliki keterkaitan dengan konsep ${cleanSubject}.`,
              C: `Penerapan ${cleanTopic} hanya berlaku pada kondisi tanpa variabel.`,
              D: `Semua pernyataan mengenai ${cleanTopic} bersifat saling bertentangan.`,
            },
            correct_key: "A",
            explanation: `Pilihan A merangkum prinsip dasar ${cleanTopic} pada mata pelajaran ${cleanSubject}. Silakan sesuaikan detail soal dan opsi sebelum menyimpan.`,
          },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const prompt = `Buat 1 soal pilihan ganda berbahasa Indonesia untuk mata pelajaran "${cleanSubject}" dengan topik "${cleanTopic}" dan tingkat kesulitan "${difficulty}".
Jika ada rumus matematika/sains, gunakan format LaTeX inline $...$.
Kembalikan HANYA JSON valid dengan struktur persis:
{
  "question": "teks pertanyaan",
  "options": { "A": "opsi A", "B": "opsi B", "C": "opsi C", "D": "opsi D" },
  "correct_key": "A" | "B" | "C" | "D",
  "explanation": "pembahasan singkat dan jelas"
}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return new Response(
        JSON.stringify({ error: `Gemini API error: ${errText}` }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiJson = await geminiRes.json();
    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const draft = JSON.parse(rawText);

    return new Response(
      JSON.stringify({ mode: "ai", draft }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Terjadi kesalahan." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
