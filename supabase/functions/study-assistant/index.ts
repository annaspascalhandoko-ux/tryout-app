import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function callGemini(prompt: string, apiKey: string, jsonMode = false) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        ...(jsonMode ? { generationConfig: { responseMimeType: "application/json" } } : {}),
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error: ${errText}`);
  }

  const data = await res.json();
  return String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "").trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const action = String(payload?.action ?? "");
    const apiKey = Deno.env.get("GEMINI_API_KEY");

    if (action === "explain_question") {
      const subjectName = String(payload?.subjectName ?? "Umum").trim();
      const questionText = String(payload?.questionText ?? "").trim();
      const options = (payload?.options ?? {}) as Record<string, string>;
      const correctKey = String(payload?.correctKey ?? "").trim();
      const studentAnswer = payload?.studentAnswer ? String(payload.studentAnswer).trim() : null;
      const existingExplanation = payload?.existingExplanation ? String(payload.existingExplanation).trim() : "";

      if (!questionText || !correctKey) {
        return jsonResponse({ error: "Data soal dan kunci jawaban wajib diisi." }, 400);
      }

      if (!apiKey) {
        const correctOption = options[correctKey] ?? "-";
        const fallbackText = [
          `Jawaban yang benar adalah **${correctKey}** (${correctOption}).`,
          studentAnswer && studentAnswer !== correctKey
            ? `Pilihanmu (${studentAnswer}: ${options[studentAnswer] ?? "-"}) belum tepat karena tidak memenuhi konsep utama pada mata pelajaran ${subjectName}.`
            : !studentAnswer
              ? `Soal ini belum sempat terjawab. Pastikan memahami konsep inti ${subjectName} pada pertanyaan di atas.`
              : `Pilihanmu (${studentAnswer}) sudah tepat!`,
          existingExplanation ? `Catatan pembahasan: ${existingExplanation}` : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        return jsonResponse({
          mode: "fallback",
          message: "GEMINI_API_KEY belum diatur di Supabase Secrets; menampilkan ringkasan terstruktur.",
          explanation: fallbackText,
        });
      }

      const optionsText = (["A", "B", "C", "D"] as const)
        .map((k) => `${k}. ${options[k] ?? "-"}`)
        .join("\n");

      const answerContext = !studentAnswer
        ? "Siswa tidak menjawab soal ini."
        : studentAnswer === correctKey
          ? `Siswa menjawab ${studentAnswer} (BENAR).`
          : `Siswa menjawab ${studentAnswer} (SALAH).`;

      const prompt = `Kamu adalah tutor belajar ramah berbahasa Indonesia untuk mata pelajaran "${subjectName}".
Jelaskan pembahasan soal pilihan ganda berikut secara ringkas, jelas, dan mudah dipahami siswa SMA/SMP.
Jika ada rumus matematika/sains, gunakan LaTeX inline $...$.

Soal:
${questionText}

Pilihan jawaban:
${optionsText}

Kunci jawaban benar: ${correctKey}
Status siswa: ${answerContext}
${existingExplanation ? `Pembahasan dasar dari guru: ${existingExplanation}` : ""}

Format jawaban dalam 2-3 paragraf singkat (tanpa markdown heading besar):
1) Alasan mengapa pilihan ${correctKey} benar (langkah penyelesaiannya).
2) Jika siswa salah/tidak menjawab, jelaskan singkat kekeliruan umum atau tips agar tidak terjebak.`;

      const explanation = await callGemini(prompt, apiKey, false);
      return jsonResponse({ mode: "ai", explanation });
    }

    if (action === "recommend_study") {
      const studentName = String(payload?.studentName ?? "Siswa").trim();
      const diagnostics = Array.isArray(payload?.diagnostics) ? payload.diagnostics : [];

      if (diagnostics.length === 0) {
        return jsonResponse({ error: "Belum ada data diagnostik tryout untuk dianalisis." }, 400);
      }

      if (!apiKey) {
        const sorted = [...diagnostics].sort(
          (a, b) => Number(a?.accuracy_pct ?? 0) - Number(b?.accuracy_pct ?? 0)
        );
        const priorities = sorted.slice(0, 3).map((item) => {
          const pct = Number(item?.accuracy_pct ?? 0);
          return {
            subject: String(item?.subject_name ?? "Mata Pelajaran"),
            focus:
              pct < 60
                ? `Akurasi masih ${pct}% (${item?.correct_count ?? 0}/${item?.total_questions ?? 0} benar) — perlu penguatan konsep dasar.`
                : pct < 80
                  ? `Akurasi ${pct}% — perbanyak latihan soal variasi sedang hingga sulit.`
                  : `Akurasi sudah kuat (${pct}%) — pertahankan dengan latihan soal HOTS dan manajemen waktu.`,
            action_steps: [
              `Review ulang pembahasan soal yang salah pada mata pelajaran ${String(item?.subject_name ?? "ini")}.`,
              "Kerjakan ulang 1 paket tryout terkait dalam minggu ini untuk mengukur kenaikan akurasi.",
            ],
          };
        });

        return jsonResponse({
          mode: "fallback",
          message: "GEMINI_API_KEY belum diatur di Supabase Secrets; menampilkan rekomendasi terstruktur.",
          recommendation: {
            summary: `Halo ${studentName}, berikut prioritas belajar berdasarkan hasil tryout terakhirmu.`,
            priorities,
          },
        });
      }

      const diagSummary = diagnostics
        .map(
          (d: Record<string, unknown>) =>
            `- ${String(d.subject_name)}: ${String(d.correct_count)}/${String(d.total_questions)} benar (${String(d.accuracy_pct)}%, level: ${String(d.mastery_level)})`
        )
        .join("\n");

      const prompt = `Kamu adalah mentor belajar pribadi berbahasa Indonesia untuk siswa bernama "${studentName}".
Berikut hasil diagnostik akurasi tryout siswa per mata pelajaran:
${diagSummary}

Berikan rekomendasi belajar yang konkret, realistis, dan memotivasi.
Kembalikan HANYA JSON valid dengan struktur persis:
{
  "summary": "ringkasan kondisi belajar siswa dalam 1-2 kalimat",
  "priorities": [
    {
      "subject": "nama mata pelajaran",
      "focus": "alasan dan materi kunci yang perlu diperkuat",
      "action_steps": ["langkah konkret 1", "langkah konkret 2"]
    }
  ]
}
Batasi maksimal 3 item di "priorities", urutkan dari mata pelajaran dengan akurasi terendah.`;

      const raw = await callGemini(prompt, apiKey, true);
      const recommendation = JSON.parse(raw);
      return jsonResponse({ mode: "ai", recommendation });
    }

    return jsonResponse({ error: "Action tidak dikenali." }, 400);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan pada asisten AI." },
      500
    );
  }
});
