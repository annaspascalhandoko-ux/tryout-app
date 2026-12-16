import 'package:flutter/material.dart';
import '../main.dart';

class ExamResultPage extends StatefulWidget {
  final int sessionId;
  const ExamResultPage({super.key, required this.sessionId});

  @override
  State<ExamResultPage> createState() => _ExamResultPageState();
}

class _ExamResultPageState extends State<ExamResultPage> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _result;
  List<Map<String, dynamic>> _review = [];
  Map<String, dynamic>? _rank;
  final Map<int, String> _images = {};

  final Map<int, bool> _aiLoading = {};
  final Map<int, String> _aiExplanations = {};
  final Map<int, String> _aiErrors = {};

  String _cleanMath(String input) {
    return input
        .replaceAll(r'\Rightarrow', '⇒')
        .replaceAll(r'\times', '×')
        .replaceAll(r'\cdot', '·')
        .replaceAll(r'\leq', '≤')
        .replaceAll(r'\geq', '≥')
        .replaceAll(r'\neq', '≠')
        .replaceAll(r'\sqrt', '√')
        .replaceAll(RegExp(r'\\frac\{([^}]+)\}\{([^}]+)\}'), r'(\1)/(\2)')
        .replaceAll(r'$', '');
  }

  Widget _buildRichText(String raw, {double fontSize = 13}) {
    final cleaned = _cleanMath(raw);
    final parts = cleaned.split('**');
    final spans = <TextSpan>[];
    for (var i = 0; i < parts.length; i++) {
      spans.add(
        TextSpan(
          text: parts[i],
          style: TextStyle(
            fontSize: fontSize,
            height: 1.5,
            color: const Color(0xFF161A22),
            fontWeight: i.isOdd ? FontWeight.w700 : FontWeight.w400,
          ),
        ),
      );
    }
    return RichText(text: TextSpan(children: spans));
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final responses = await Future.wait<dynamic>(<Future<dynamic>>[
        supabase.rpc(
          'get_student_exam_result',
          params: {'p_session_id': widget.sessionId},
        ),
        supabase.rpc(
          'get_student_exam_review',
          params: {'p_session_id': widget.sessionId},
        ),
        supabase.rpc(
          'get_student_exam_rank',
          params: {'p_session_id': widget.sessionId},
        ),
        supabase.rpc(
          'get_student_question_images',
          params: {'p_session_id': widget.sessionId},
        ),
      ]);

      final resList = responses[0] as List;
      final revList = responses[1] as List;
      final rankList = responses[2] as List;
      final imgList = List<Map<String, dynamic>>.from(responses[3] as List);
      for (final img in imgList) {
        final qId = (img['question_id'] as num?)?.toInt();
        final url = img['image_url']?.toString();
        if (qId != null && url != null && url.isNotEmpty) {
          _images[qId] = url;
        }
      }

      if (!mounted) return;
      setState(() {
        _result = resList.isNotEmpty
            ? Map<String, dynamic>.from(resList.first as Map)
            : null;
        _review = List<Map<String, dynamic>>.from(revList);
        _rank = rankList.isNotEmpty
            ? Map<String, dynamic>.from(rankList.first as Map)
            : null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Hasil belum tersedia: $e';
        _loading = false;
      });
    }
  }

  Future<void> _explainWithAi(Map<String, dynamic> item) async {
    final qId = (item['question_id'] as num).toInt();
    setState(() {
      _aiLoading[qId] = true;
      _aiErrors.remove(qId);
    });

    try {
      final res = await supabase.functions.invoke(
        'study-assistant',
        body: {
          'action': 'explain_question',
          'subjectName': _result?['subject_name'] ?? 'Umum',
          'questionText': item['question_text'],
          'options': item['options'],
          'correctKey': item['correct_key'],
          'studentAnswer': item['student_answer'],
          'existingExplanation': item['explanation'],
        },
      );
      final data = res.data as Map<String, dynamic>?;
      final text = data?['explanation']?.toString();
      if (text == null || text.isEmpty) {
        throw Exception(data?['error'] ?? 'Penjelasan tidak tersedia.');
      }
      if (!mounted) return;
      setState(() => _aiExplanations[qId] = text);
    } catch (e) {
      if (!mounted) return;
      setState(() => _aiErrors[qId] = 'Gagal memuat AI: $e');
    } finally {
      if (mounted) setState(() => _aiLoading[qId] = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Hasil Tryout')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _result == null
                  ? const Center(child: Text('Hasil tidak ditemukan.'))
                  : ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(18),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  (_result!['tryout_title'] ?? 'Tryout')
                                      .toString(),
                                  style: const TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Skor Akhir: ${_result!['score']}',
                                  style: const TextStyle(
                                    fontSize: 28,
                                    fontWeight: FontWeight.w800,
                                    color: Color(0xFF1B4D3E),
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  'Benar ${_result!['correct_count']} · Salah ${_result!['wrong_count']} · Kosong ${_result!['unanswered_count']}',
                                ),
                                if (_rank != null) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    'Peringkat #${_rank!['rank']} dari ${_rank!['total_participants']} peserta',
                                    style: const TextStyle(
                                      color: Color(0xFF4B5563),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'Pembahasan & Kunci Jawaban',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 8),
                        ..._review.map((item) {
                          final qId = (item['question_id'] as num).toInt();
                          final isCorrect = item['is_correct'] == true;
                          final studentAns = item['student_answer']?.toString();
                          final loadingAi = _aiLoading[qId] == true;
                          final aiText = _aiExplanations[qId];
                          final aiErr = _aiErrors[qId];

                          return Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        'SOAL ${item['question_order']}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 12,
                                        ),
                                      ),
                                      Text(
                                        studentAns == null
                                            ? 'Kosong'
                                            : isCorrect
                                                ? 'Benar'
                                                : 'Salah',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w700,
                                          color: isCorrect
                                              ? const Color(0xFF15803D)
                                              : const Color(0xFFB45309),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 8),
                                  _buildRichText(
                                    (item['question_text'] ?? '').toString(),
                                    fontSize: 15,
                                  ),
                                  if (_images[qId] != null) ...[
                                    const SizedBox(height: 8),
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(8),
                                      child: Image.network(
                                        _images[qId]!,
                                        fit: BoxFit.contain,
                                        errorBuilder: (_, __, ___) =>
                                            const SizedBox.shrink(),
                                      ),
                                    ),
                                  ],
                                  const SizedBox(height: 8),
                                  Text(
                                    'Kunci: ${item['correct_key']} · Jawabanmu: ${studentAns ?? '—'}',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      color: Color(0xFF4B5563),
                                    ),
                                  ),
                                  if ((item['explanation'] ?? '')
                                      .toString()
                                      .isNotEmpty) ...[
                                    const SizedBox(height: 8),
                                    Text(
                                      'Pembahasan: ${item['explanation']}',
                                      style: const TextStyle(fontSize: 13),
                                    ),
                                  ],
                                  const SizedBox(height: 10),
                                  OutlinedButton.icon(
                                    onPressed: loadingAi
                                        ? null
                                        : () => _explainWithAi(item),
                                    icon: const Icon(Icons.auto_awesome,
                                        size: 16),
                                    label: Text(
                                      loadingAi
                                          ? 'Menyusun penjelasan AI…'
                                          : 'Jelaskan dengan AI',
                                    ),
                                  ),
                                  if (aiErr != null)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 6),
                                      child: Text(
                                        aiErr,
                                        style: const TextStyle(
                                          color: Colors.red,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ),
                                  if (aiText != null)
                                    Container(
                                      margin: const EdgeInsets.only(top: 10),
                                      padding: const EdgeInsets.all(12),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF7F6F2),
                                        borderRadius: BorderRadius.circular(10),
                                        border: Border.all(
                                          color: const Color(0xFFE5E2DA),
                                        ),
                                      ),
                                      child: _buildRichText(aiText, fontSize: 13),
                                    ),
                                ],
                              ),
                            ),
                          );
                        }),
                      ],
                    ),
    );
  }
}
