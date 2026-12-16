import 'dart:async';
import 'package:flutter/material.dart';
import '../main.dart';
import 'exam_result_page.dart';

class ExamSessionPage extends StatefulWidget {
  final int sessionId;
  final String initialTitle;
  const ExamSessionPage({
    super.key,
    required this.sessionId,
    this.initialTitle = 'Sesi Ujian',
  });

  @override
  State<ExamSessionPage> createState() => _ExamSessionPageState();
}

class _ExamSessionPageState extends State<ExamSessionPage> {
  bool _loading = true;
  bool _submitting = false;
  String? _error;

  late String _title;
  List<Map<String, dynamic>> _questions = [];
  final Map<int, String> _answers = {};
  final Map<int, String> _images = {};
  final Map<int, String> _saveStates = {}; // 'saving' | 'saved' | 'error'
  int _currentIndex = 0;
  int _remainingSeconds = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _title = widget.initialTitle;
    _loadSession();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _loadSession() async {
    try {
      final sessionRows = await supabase.rpc(
        'get_student_exam_session',
        params: {'p_session_id': widget.sessionId},
      ) as List;

      if (sessionRows.isEmpty) {
        throw Exception('Sesi ujian tidak ditemukan.');
      }

      final session = sessionRows.first as Map<String, dynamic>;
      final status = session['status']?.toString();
      if (status == 'submitted' || status == 'auto_submitted') {
        if (!mounted) return;
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => ExamResultPage(sessionId: widget.sessionId),
          ),
        );
        return;
      }

      final results = await Future.wait<dynamic>(<Future<dynamic>>[
        supabase.rpc(
          'get_student_exam_questions',
          params: {'p_session_id': widget.sessionId},
        ),
        supabase
            .from('answers')
            .select('question_id,student_answer')
            .eq('session_id', widget.sessionId),
        supabase.rpc(
          'get_student_question_images',
          params: {'p_session_id': widget.sessionId},
        ),
      ]);

      final questions = List<Map<String, dynamic>>.from(results[0] as List);
      final savedAnswers = List<Map<String, dynamic>>.from(results[1] as List);
      final imageRows = List<Map<String, dynamic>>.from(results[2] as List);
      for (final img in imageRows) {
        final qId = (img['question_id'] as num?)?.toInt();
        final url = img['image_url']?.toString();
        if (qId != null && url != null && url.isNotEmpty) {
          _images[qId] = url;
        }
      }
      for (final ans in savedAnswers) {
        final qId = (ans['question_id'] as num?)?.toInt();
        final choice = ans['student_answer']?.toString();
        if (qId != null && choice != null && choice.isNotEmpty) {
          _answers[qId] = choice;
          _saveStates[qId] = 'saved';
        }
      }

      final expiresAt = DateTime.tryParse(
        (session['expires_at'] ?? '').toString(),
      );
      final serverNow = DateTime.tryParse(
        (session['server_now'] ?? '').toString(),
      ) ?? DateTime.now().toUtc();
      final rem = expiresAt != null
          ? expiresAt.difference(serverNow).inSeconds
          : 0;

      if (rem <= 0) {
        await _finishExam(auto: true);
        return;
      }

      if (!mounted) return;
      setState(() {
        _title = (session['tryout_title'] ?? widget.initialTitle).toString();
        _questions = questions;
        _remainingSeconds = rem;
        _loading = false;
      });

      _timer?.cancel();
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted) return;
        if (_remainingSeconds <= 1) {
          _timer?.cancel();
          _finishExam(auto: true);
        } else {
          setState(() => _remainingSeconds -= 1);
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat sesi ujian: $e';
        _loading = false;
      });
    }
  }

  Future<void> _selectAnswer(int questionId, String choice) async {
    setState(() {
      _answers[questionId] = choice;
      _saveStates[questionId] = 'saving';
    });
    try {
      await supabase.rpc(
        'save_student_exam_answer',
        params: {
          'p_session_id': widget.sessionId,
          'p_question_id': questionId,
          'p_student_answer': choice,
        },
      );
      if (!mounted) return;
      setState(() => _saveStates[questionId] = 'saved');
    } catch (e) {
      if (!mounted) return;
      setState(() => _saveStates[questionId] = 'error');
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Gagal menyimpan jawaban: $e')),
      );
    }
  }

  Future<void> _finishExam({bool auto = false}) async {
    if (_submitting) return;
    if (!auto) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Kumpulkan Tryout?'),
          content: Text(
            'Kamu sudah menjawab ${_answers.length} dari ${_questions.length} soal.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Batal'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Kumpulkan'),
            ),
          ],
        ),
      );
      if (confirm != true) return;
    }

    setState(() => _submitting = true);
    try {
      await supabase.rpc(
        'finalize_student_exam_session',
        params: {'p_session_id': widget.sessionId},
      );
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => ExamResultPage(sessionId: widget.sessionId),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Gagal mengumpulkan ujian: $e')),
      );
    }
  }

  String _formatClock(int sec) {
    final m = (sec ~/ 60).toString().padLeft(2, '0');
    final s = (sec % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_title),
        actions: [
          Center(
            child: Padding(
              padding: const EdgeInsets.only(right: 16),
              child: Text(
                _formatClock(_remainingSeconds),
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 16,
                ),
              ),
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _questions.isEmpty
                  ? const Center(child: Text('Belum ada soal di tryout ini.'))
                  : _buildQuestionView(),
    );
  }

  Widget _buildQuestionView() {
    final q = _questions[_currentIndex];
    final qId = (q['question_id'] as num).toInt();
    final options = (q['options'] as Map?) ?? {};
    final selected = _answers[qId];
    final imageUrl = _images[qId];
    final saveState = _saveStates[qId];

    return Column(
      children: [
        Container(
          height: 54,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(bottom: BorderSide(color: Color(0xFFE5E2DA))),
          ),
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: _questions.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (context, idx) {
              final itemId = (_questions[idx]['question_id'] as num).toInt();
              final isCurrent = idx == _currentIndex;
              final isAnswered = _answers.containsKey(itemId);
              return InkWell(
                onTap: () => setState(() => _currentIndex = idx),
                borderRadius: BorderRadius.circular(8),
                child: Container(
                  width: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: isCurrent
                        ? const Color(0xFF1B4D3E)
                        : isAnswered
                            ? const Color(0xFFEAF3EF)
                            : const Color(0xFFF2F0EA),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: isCurrent || isAnswered
                          ? const Color(0xFF1B4D3E)
                          : const Color(0xFFD2CEC3),
                    ),
                  ),
                  child: Text(
                    '${idx + 1}',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: isCurrent
                          ? Colors.white
                          : isAnswered
                              ? const Color(0xFF1B4D3E)
                              : const Color(0xFF161A22),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Soal ${_currentIndex + 1} dari ${_questions.length}',
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      color: Color(0xFF1B4D3E),
                    ),
                  ),
                  if (saveState != null)
                    Text(
                      saveState == 'saving'
                          ? 'Menyimpan…'
                          : saveState == 'saved'
                              ? 'Tersimpan'
                              : 'Gagal simpan',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: saveState == 'error'
                            ? const Color(0xFFB91C1C)
                            : const Color(0xFF15803D),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                (q['question_text'] ?? '').toString(),
                style: const TextStyle(fontSize: 16, height: 1.5),
              ),
              if (imageUrl != null) ...[
                const SizedBox(height: 12),
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.network(
                    imageUrl,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                  ),
                ),
              ],
              const SizedBox(height: 18),
              ...['A', 'B', 'C', 'D'].map((key) {
                final text = (options[key] ?? '—').toString();
                final isSelected = selected == key;
                return Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  color: isSelected ? const Color(0xFFEAF3EF) : Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(
                      color: isSelected
                          ? const Color(0xFF1B4D3E)
                          : const Color(0xFFE5E2DA),
                      width: isSelected ? 1.8 : 1,
                    ),
                  ),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: isSelected
                          ? const Color(0xFF1B4D3E)
                          : const Color(0xFFF2F0EA),
                      foregroundColor:
                          isSelected ? Colors.white : const Color(0xFF161A22),
                      child: Text(key),
                    ),
                    title: Text(text),
                    onTap: () => _selectAnswer(qId, key),
                  ),
                );
              }),
            ],
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                OutlinedButton(
                  onPressed: _currentIndex > 0
                      ? () => setState(() => _currentIndex -= 1)
                      : null,
                  child: const Text('Sebelumnya'),
                ),
                const Spacer(),
                if (_currentIndex < _questions.length - 1)
                  FilledButton(
                    onPressed: () => setState(() => _currentIndex += 1),
                    child: const Text('Berikutnya'),
                  )
                else
                  FilledButton(
                    onPressed: _submitting ? null : () => _finishExam(),
                    child: Text(_submitting ? 'Mengumpulkan…' : 'Selesai'),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
