import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../main.dart';
import '../ml/score_prediction_ml.dart';
import 'exam_result_page.dart';
import 'exam_session_page.dart';

class StudentHomePage extends StatefulWidget {
  final Map<String, dynamic> profile;
  const StudentHomePage({super.key, required this.profile});

  @override
  State<StudentHomePage> createState() => _StudentHomePageState();
}

class _StudentHomePageState extends State<StudentHomePage> {
  int _tabIndex = 0;
  bool _loading = true;
  String? _error;

  List<Map<String, dynamic>> _tryouts = [];
  Map<String, dynamic>? _ongoingSession;
  List<Map<String, dynamic>> _diagnostics = [];
  List<Map<String, dynamic>> _history = [];

  bool _aiLoading = false;
  Map<String, dynamic>? _aiPlan;
  String? _aiNotice;
  String? _aiError;

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  Future<void> _loadAll() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final userId = supabase.auth.currentUser?.id;
      final now = DateTime.now().toUtc().toIso8601String();

      final results = await Future.wait<dynamic>(<Future<dynamic>>[
        supabase
            .from('tryouts')
            .select('id,title,description,duration,start_at,end_at,subjects(name)')
            .eq('status', 'published')
            .lte('start_at', now)
            .gte('end_at', now)
            .order('start_at', ascending: false),
        supabase.rpc('get_student_topic_diagnostics'),
        supabase.rpc('get_student_exam_history'),
        if (userId != null)
          supabase
              .from('exam_sessions')
              .select('id,tryouts(title)')
              .eq('student_id', userId)
              .eq('status', 'in_progress')
              .order('started_at', ascending: false)
              .limit(1)
              .maybeSingle(),
      ]);

      if (!mounted) return;
      setState(() {
        _tryouts = List<Map<String, dynamic>>.from(results[0] as List);
        _diagnostics = List<Map<String, dynamic>>.from(results[1] as List);
        _history = List<Map<String, dynamic>>.from(results[2] as List);
        _ongoingSession =
            results.length > 3 ? results[3] as Map<String, dynamic>? : null;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat data: $e';
        _loading = false;
      });
    }
  }

  Future<void> _requestAiRecommendation() async {
    if (_diagnostics.isEmpty) return;
    setState(() {
      _aiLoading = true;
      _aiError = null;
      _aiNotice = null;
    });
    try {
      final res = await supabase.functions.invoke(
        'study-assistant',
        body: {
          'action': 'recommend_study',
          'studentName': widget.profile['nama'] ?? 'Siswa',
          'diagnostics': _diagnostics,
        },
      );
      final data = res.data as Map<String, dynamic>?;
      final rec = data?['recommendation'] as Map<String, dynamic>?;
      if (rec == null) {
        throw Exception(data?['error'] ?? 'Rekomendasi tidak tersedia.');
      }
      if (!mounted) return;
      setState(() {
        _aiPlan = rec;
        _aiNotice = data?['message']?.toString();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _aiError = 'Gagal memuat rekomendasi AI: $e');
    } finally {
      if (mounted) setState(() => _aiLoading = false);
    }
  }

  Future<void> _startOrResumeTryout(Map<String, dynamic> tryout) async {
    final userId = supabase.auth.currentUser?.id;
    if (userId == null) return;
    final tryoutId = (tryout['id'] as num).toInt();

    try {
      final existing = await supabase
          .from('exam_sessions')
          .select('id,status')
          .eq('tryout_id', tryoutId)
          .eq('student_id', userId)
          .maybeSingle();

      int sessionId;
      if (existing != null) {
        sessionId = (existing['id'] as num).toInt();
        final status = existing['status']?.toString();
        if (status == 'submitted' || status == 'auto_submitted') {
          if (!mounted) return;
          await Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => ExamResultPage(sessionId: sessionId),
            ),
          );
          _loadAll();
          return;
        }
      } else {
        final created = await supabase
            .from('exam_sessions')
            .insert({
              'tryout_id': tryoutId,
              'student_id': userId,
            })
            .select('id')
            .single();
        sessionId = (created['id'] as num).toInt();
      }

      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => ExamSessionPage(
            sessionId: sessionId,
            initialTitle: (tryout['title'] ?? 'Sesi Ujian').toString(),
          ),
        ),
      );
      _loadAll();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Tidak bisa memulai tryout: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final nama = (widget.profile['nama'] ?? 'Siswa').toString();
    final titles = ['Beranda', 'Tryout Aktif', 'Riwayat & ML'];

    return Scaffold(
      appBar: AppBar(
        title: Text('RuangUji · ${titles[_tabIndex]}'),
        actions: [
          IconButton(
            onPressed: _loadAll,
            icon: const Icon(Icons.refresh),
            tooltip: 'Muat ulang',
          ),
          IconButton(
            onPressed: () => supabase.auth.signOut(),
            icon: const Icon(Icons.logout),
            tooltip: 'Keluar',
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_error!, textAlign: TextAlign.center),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _loadAll,
                          child: const Text('Coba lagi'),
                        ),
                      ],
                    ),
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadAll,
                  child: IndexedStack(
                    index: _tabIndex,
                    children: [
                      _buildDashboardTab(nama),
                      _buildTryoutsTab(),
                      _buildHistoryTab(),
                    ],
                  ),
                ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.dashboard_outlined),
            selectedIcon: Icon(Icons.dashboard),
            label: 'Beranda',
          ),
          NavigationDestination(
            icon: Icon(Icons.assignment_outlined),
            selectedIcon: Icon(Icons.assignment),
            label: 'Tryout',
          ),
          NavigationDestination(
            icon: Icon(Icons.insights_outlined),
            selectedIcon: Icon(Icons.insights),
            label: 'Riwayat',
          ),
        ],
      ),
    );
  }

  Widget _buildDashboardTab(String nama) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: const Color(0xFF12171E),
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFF1B4D3E),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Text(
                    'RUANG BELAJAR SISWA',
                    style: TextStyle(
                      color: Color(0xFFEAF3EF),
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.9,
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  'Selamat datang, $nama',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '${_tryouts.length} tryout aktif · ${_history.length} tryout selesai',
                  style: const TextStyle(color: Color(0xFFCBD5E1)),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () => setState(() => _tabIndex = 1),
                  child: const Text('Lihat Tryout Tersedia'),
                ),
              ],
            ),
          ),
        ),
        if (_ongoingSession != null) ...[
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const Icon(Icons.timer, color: Color(0xFFD97706)),
              title: const Text('Sesi ujian sedang berlangsung'),
              subtitle: Text(
                ((_ongoingSession!['tryouts'] as Map?)?['title'] ?? 'Tryout')
                    .toString(),
              ),
              trailing: FilledButton(
                onPressed: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => ExamSessionPage(
                        sessionId: (_ongoingSession!['id'] as num).toInt(),
                      ),
                    ),
                  );
                  _loadAll();
                },
                child: const Text('Lanjut'),
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'Diagnostik Penguasaan Materi',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            ),
            if (_diagnostics.isNotEmpty)
              TextButton.icon(
                onPressed: _aiLoading ? null : _requestAiRecommendation,
                icon: const Icon(Icons.auto_awesome, size: 18),
                label: Text(_aiLoading ? 'Memuat…' : 'Saran AI'),
              ),
          ],
        ),
        const SizedBox(height: 8),
        if (_diagnostics.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'Selesaikan minimal 1 tryout untuk melihat pemetaan penguasaan materi dan rekomendasi belajar AI.',
              ),
            ),
          )
        else ...[
          ..._diagnostics.map((d) {
            final pct = ((d['accuracy_pct'] ?? 0) as num).toDouble();
            return Card(
              margin: const EdgeInsets.only(bottom: 8),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          (d['subject_name'] ?? 'Mapel').toString(),
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        Text(
                          '${d['correct_count']}/${d['total_questions']} (${pct.toStringAsFixed(1)}%) · ${d['mastery_level']}',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    LinearProgressIndicator(
                      value: (pct / 100.0).clamp(0.0, 1.0),
                      minHeight: 7,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ],
                ),
              ),
            );
          }),
          if (_aiError != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                _aiError!,
                style: const TextStyle(color: Colors.red, fontSize: 12),
              ),
            ),
          if (_aiPlan != null) ...[
            const SizedBox(height: 8),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.auto_awesome,
                            size: 18, color: Color(0xFF1B4D3E)),
                        SizedBox(width: 6),
                        Text(
                          'Rekomendasi Belajar AI',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF1B4D3E),
                          ),
                        ),
                      ],
                    ),
                    if (_aiNotice != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        _aiNotice!,
                        style: const TextStyle(
                            fontSize: 11, color: Color(0xFF6B7280)),
                      ),
                    ],
                    const SizedBox(height: 8),
                    Text((_aiPlan!['summary'] ?? '').toString()),
                    const SizedBox(height: 10),
                    ...((_aiPlan!['priorities'] as List?) ?? []).map((p) {
                      final item = p as Map<String, dynamic>;
                      final steps = (item['action_steps'] as List?) ?? [];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '• ${item['subject']}',
                              style:
                                  const TextStyle(fontWeight: FontWeight.w700),
                            ),
                            Text(
                              (item['focus'] ?? '').toString(),
                              style: const TextStyle(fontSize: 13),
                            ),
                            ...steps.map(
                              (s) => Padding(
                                padding: const EdgeInsets.only(left: 12, top: 2),
                                child: Text(
                                  '- $s',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: Color(0xFF4B5563),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      );
                    }),
                  ],
                ),
              ),
            ),
          ],
        ],
      ],
    );
  }

  Widget _buildTryoutsTab() {
    if (_tryouts.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(20),
        children: const [
          Card(
            child: Padding(
              padding: EdgeInsets.all(20),
              child: Text('Belum ada paket tryout yang sedang dibuka saat ini.'),
            ),
          ),
        ],
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: _tryouts.length,
      itemBuilder: (context, idx) {
        final t = _tryouts[idx];
        final subjectName =
            ((t['subjects'] as Map?)?['name'] ?? 'Umum').toString();
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  subjectName.toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF1B4D3E),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  (t['title'] ?? 'Tryout').toString(),
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if ((t['description'] ?? '').toString().isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    t['description'].toString(),
                    style: const TextStyle(color: Color(0xFF6B7280)),
                  ),
                ],
                const SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Durasi ${t['duration']} menit',
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFF4B5563),
                      ),
                    ),
                    FilledButton(
                      onPressed: () => _startOrResumeTryout(t),
                      child: const Text('Buka / Kerjakan'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildHistoryTab() {
    if (_history.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(20),
        children: const [
          Card(
            child: Padding(
              padding: EdgeInsets.all(20),
              child: Text('Belum ada riwayat pengerjaan tryout.'),
            ),
          ),
        ],
      );
    }

    final chronological = _history.reversed
        .take(8)
        .map((e) => ((e['score'] ?? 0) as num).toDouble())
        .toList();
    final prediction = predictNextScore(chronological);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (prediction != null) ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Chip(
                        label: const Text('ML · Regresi Linear'),
                        visualDensity: VisualDensity.compact,
                      ),
                      const SizedBox(width: 8),
                      Chip(
                        label: Text('Tren ${prediction.trend}'),
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Proyeksi skor tryout berikutnya: ${prediction.predictedScore}',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Laju ${prediction.slope >= 0 ? '+' : ''}${prediction.slope} poin/sesi · R² = ${prediction.rSquared}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xFF6B7280),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
        ],
        ..._history.map((item) {
          final sessionId = (item['session_id'] as num).toInt();
          final submittedAt = DateTime.tryParse(
            (item['submitted_at'] ?? '').toString(),
          );
          final dateStr = submittedAt != null
              ? DateFormat('d MMM yyyy, HH:mm', 'id_ID').format(submittedAt.toLocal())
              : '—';

          return Card(
            margin: const EdgeInsets.only(bottom: 10),
            child: ListTile(
              title: Text((item['tryout_title'] ?? 'Tryout').toString()),
              subtitle: Text('$dateStr · ${item['total_questions']} soal'),
              trailing: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${item['score']}',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1B4D3E),
                    ),
                  ),
                  const Text('Lihat hasil', style: TextStyle(fontSize: 11)),
                ],
              ),
              onTap: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => ExamResultPage(sessionId: sessionId),
                  ),
                );
                _loadAll();
              },
            ),
          );
        }),
      ],
    );
  }
}
