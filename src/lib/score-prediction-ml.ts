export type ScorePrediction = {
  predictedScore: number;
  slope: number;
  intercept: number;
  rSquared: number;
  trend: 'Naik' | 'Stabil' | 'Turun';
  sampleCount: number;
};

/**
 * Predicts the next tryout score using Ordinary Least Squares (OLS) Linear Regression
 * over chronological scores (x = 1..n).
 */
export function predictNextScore(scores: number[]): ScorePrediction | null {
  const valid = scores.filter((s) => Number.isFinite(s));
  const n = valid.length;
  if (n < 2) return null;

  const meanX = (n + 1) / 2;
  const meanY = valid.reduce((sum, y) => sum + y, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = i + 1 - meanX;
    const dy = valid[i] - meanY;
    num += dx * dy;
    den += dx * dx;
  }

  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  const rawNext = slope * (n + 1) + intercept;
  const predictedScore = Math.round(Math.max(0, Math.min(100, rawNext)) * 10) / 10;

  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i += 1) {
    const yHat = slope * (i + 1) + intercept;
    ssTot += (valid[i] - meanY) ** 2;
    ssRes += (valid[i] - yHat) ** 2;
  }
  const rSquared = ssTot === 0 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / ssTot));

  const trend: ScorePrediction['trend'] =
    slope >= 1.5 ? 'Naik' : slope <= -1.5 ? 'Turun' : 'Stabil';

  return {
    predictedScore,
    slope: Math.round(slope * 100) / 100,
    intercept: Math.round(intercept * 100) / 100,
    rSquared: Math.round(rSquared * 100) / 100,
    trend,
    sampleCount: n,
  };
}
