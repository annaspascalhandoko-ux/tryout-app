export type QuestionDifficultyInput = {
  question_order: number;
  graded_session_count: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
};

export type QuestionDifficultyPrediction = {
  level: 'Mudah' | 'Sedang' | 'Sulit';
  tone: 'success' | 'primary' | 'warning';
  method: 'K-Means' | 'rule';
};

type Point = {
  questionOrder: number;
  successRate: number;
  unansweredRate: number;
};

const distanceSquared = (a: Point, b: Point) =>
  (a.successRate - b.successRate) ** 2 + (a.unansweredRate - b.unansweredRate) ** 2;

/** Groups questions by answer patterns. Cluster names are assigned by average success rate. */
export function predictQuestionDifficulty(
  questions: QuestionDifficultyInput[],
): Map<number, QuestionDifficultyPrediction> {
  const points: Point[] = questions.flatMap((question) => {
    const count = Number(question.graded_session_count);
    if (count <= 0) return [];
    return [{
      questionOrder: question.question_order,
      successRate: Number(question.correct_count) / count,
      unansweredRate: Number(question.unanswered_count) / count,
    }];
  });

  const unique = points.filter((point, index) =>
    points.findIndex((candidate) => candidate.successRate === point.successRate
      && candidate.unansweredRate === point.unansweredRate) === index,
  );
  if (unique.length < 3) return new Map();

  const k = Math.min(3, unique.length);
  const sorted = [...unique].sort((a, b) => a.successRate - b.successRate || a.unansweredRate - b.unansweredRate);
  let centroids = Array.from({ length: k }, (_, index) => ({
    ...sorted[Math.round((index * (sorted.length - 1)) / (k - 1))],
  }));
  let assignments = new Array(points.length).fill(-1) as number[];

  for (let iteration = 0; iteration < 30; iteration += 1) {
    let changed = false;
    assignments = points.map((point) => {
      let closest = 0;
      for (let index = 1; index < centroids.length; index += 1) {
        if (distanceSquared(point, centroids[index]) < distanceSquared(point, centroids[closest])) closest = index;
      }
      return closest;
    });

    const next = centroids.map((centroid, cluster) => {
      const members = points.filter((_, index) => assignments[index] === cluster);
      if (!members.length) return centroid;
      return {
        questionOrder: centroid.questionOrder,
        successRate: members.reduce((sum, point) => sum + point.successRate, 0) / members.length,
        unansweredRate: members.reduce((sum, point) => sum + point.unansweredRate, 0) / members.length,
      };
    });
    changed = next.some((center, index) => distanceSquared(center, centroids[index]) > 1e-8);
    centroids = next;
    if (!changed) break;
  }

  const clusterSuccess = centroids.map((_, cluster) => {
    const members = points.filter((__, index) => assignments[index] === cluster);
    return members.length ? members.reduce((sum, point) => sum + point.successRate, 0) / members.length : -1;
  });
  const orderedClusters = centroids
    .map((_, index) => index)
    .filter((index) => clusterSuccess[index] >= 0)
    .sort((a, b) => clusterSuccess[b] - clusterSuccess[a]);
  const labels: QuestionDifficultyPrediction['level'][] =
    orderedClusters.length === 1 ? ['Sedang']
      : orderedClusters.length === 2 ? ['Mudah', 'Sulit']
        : ['Mudah', 'Sedang', 'Sulit'];
  const tones: Record<QuestionDifficultyPrediction['level'], QuestionDifficultyPrediction['tone']> = {
    Mudah: 'success', Sedang: 'primary', Sulit: 'warning',
  };
  const clusterLabels = new Map(orderedClusters.map((cluster, index) => [cluster, labels[index]]));

  return new Map(points.map((point, index) => {
    const level = clusterLabels.get(assignments[index]) ?? 'Sedang';
    return [point.questionOrder, { level, tone: tones[level], method: 'K-Means' }];
  }));
}
