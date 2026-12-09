class ScorePrediction {
  final double predictedScore;
  final double slope;
  final double intercept;
  final double rSquared;
  final String trend; // 'Naik' | 'Stabil' | 'Turun'
  final int sampleCount;

  const ScorePrediction({
    required this.predictedScore,
    required this.slope,
    required this.intercept,
    required this.rSquared,
    required this.trend,
    required this.sampleCount,
  });
}

/// Ordinary Least Squares (OLS) Linear Regression over chronological scores (x = 1..n).
ScorePrediction? predictNextScore(List<double> scores) {
  final valid = scores.where((s) => s.isFinite).toList();
  final n = valid.length;
  if (n < 2) return null;

  final meanX = (n + 1) / 2.0;
  final meanY = valid.reduce((a, b) => a + b) / n;

  double num = 0;
  double den = 0;
  for (var i = 0; i < n; i++) {
    final dx = (i + 1) - meanX;
    final dy = valid[i] - meanY;
    num += dx * dy;
    den += dx * dx;
  }

  final slope = den == 0 ? 0.0 : num / den;
  final intercept = meanY - slope * meanX;
  final rawNext = slope * (n + 1) + intercept;
  final clamped = rawNext.clamp(0.0, 100.0);
  final predictedScore = (clamped * 10).roundToDouble() / 10.0;

  double ssTot = 0;
  double ssRes = 0;
  for (var i = 0; i < n; i++) {
    final yHat = slope * (i + 1) + intercept;
    final dy = valid[i] - meanY;
    final dr = valid[i] - yHat;
    ssTot += dy * dy;
    ssRes += dr * dr;
  }
  final rSquared =
      ssTot == 0 ? 1.0 : (1.0 - ssRes / ssTot).clamp(0.0, 1.0);

  final trend = slope >= 1.5
      ? 'Naik'
      : slope <= -1.5
          ? 'Turun'
          : 'Stabil';

  return ScorePrediction(
    predictedScore: predictedScore,
    slope: (slope * 100).roundToDouble() / 100.0,
    intercept: (intercept * 100).roundToDouble() / 100.0,
    rSquared: (rSquared * 100).roundToDouble() / 100.0,
    trend: trend,
    sampleCount: n,
  );
}
