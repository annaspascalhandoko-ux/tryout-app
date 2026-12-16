export type ParticipantActivityInput = {
  student_name: string;
  score: number | null;
  is_graded: boolean;
  status: 'submitted' | 'auto_submitted';
};

export type ParticipantSegmentLevel = 'Unggul' | 'Berkembang' | 'Perlu Pendampingan';

export type ParticipantSegment = {
  studentName: string;
  level: ParticipantSegmentLevel;
  tone: 'success' | 'primary' | 'warning';
  avgScore: number;
  sessionCount: number;
  manualRate: number;
};

type StudentPoint = {
  studentName: string;
  avgScore: number;
  normScore: number;
  manualRate: number;
  sessionCount: number;
};

const distSq = (a: { normScore: number; manualRate: number }, b: { normScore: number; manualRate: number }) =>
  (a.normScore - b.normScore) ** 2 + (a.manualRate - b.manualRate) ** 2;

/**
 * Segments participants into 3 learning profiles (Unggul, Berkembang, Perlu Pendampingan)
 * using K-Means clustering over average score and manual-submission consistency.
 */
export function segmentParticipants(
  activities: ParticipantActivityInput[],
): Map<string, ParticipantSegment> {
  const grouped = new Map<string, { scores: number[]; manual: number; total: number }>();
  for (const act of activities) {
    if (!act.is_graded || act.score === null) continue;
    const entry = grouped.get(act.student_name) ?? { scores: [], manual: 0, total: 0 };
    entry.scores.push(Number(act.score));
    if (act.status === 'submitted') entry.manual += 1;
    entry.total += 1;
    grouped.set(act.student_name, entry);
  }

  const rawPoints = Array.from(grouped.entries()).map(([studentName, data]) => {
    const avgScore = data.scores.reduce((s, v) => s + v, 0) / data.scores.length;
    return {
      studentName,
      avgScore,
      manualRate: data.manual / data.total,
      sessionCount: data.total,
    };
  });

  if (rawPoints.length < 3) return new Map();

  const maxScore = Math.max(1, ...rawPoints.map((p) => p.avgScore));
  const points: StudentPoint[] = rawPoints.map((p) => ({
    ...p,
    normScore: p.avgScore / maxScore,
  }));

  const unique = points.filter((point, index) =>
    points.findIndex((c) => c.normScore === point.normScore && c.manualRate === point.manualRate) === index,
  );
  if (unique.length < 3) return new Map();

  const k = 3;
  const sorted = [...unique].sort((a, b) => a.normScore - b.normScore || a.manualRate - b.manualRate);
  let centroids = Array.from({ length: k }, (_, i) => ({
    normScore: sorted[Math.round((i * (sorted.length - 1)) / (k - 1))].normScore,
    manualRate: sorted[Math.round((i * (sorted.length - 1)) / (k - 1))].manualRate,
  }));
  let assignments = new Array(points.length).fill(0) as number[];

  for (let iter = 0; iter < 30; iter += 1) {
    assignments = points.map((p) => {
      let best = 0;
      for (let i = 1; i < centroids.length; i += 1) {
        if (distSq(p, centroids[i]) < distSq(p, centroids[best])) best = i;
      }
      return best;
    });

    const next = centroids.map((c, cluster) => {
      const members = points.filter((_, idx) => assignments[idx] === cluster);
      if (!members.length) return c;
      return {
        normScore: members.reduce((s, m) => s + m.normScore, 0) / members.length,
        manualRate: members.reduce((s, m) => s + m.manualRate, 0) / members.length,
      };
    });

    const changed = next.some((c, i) => distSq(c, centroids[i]) > 1e-8);
    centroids = next;
    if (!changed) break;
  }

  const clusterAvg = centroids.map((_, cluster) => {
    const members = points.filter((__, idx) => assignments[idx] === cluster);
    return members.length ? members.reduce((s, m) => s + m.avgScore, 0) / members.length : -1;
  });

  const ordered = centroids
    .map((_, i) => i)
    .filter((i) => clusterAvg[i] >= 0)
    .sort((a, b) => clusterAvg[b] - clusterAvg[a]);

  const labels: ParticipantSegmentLevel[] =
    ordered.length === 1
      ? ['Berkembang']
      : ordered.length === 2
        ? ['Unggul', 'Perlu Pendampingan']
        : ['Unggul', 'Berkembang', 'Perlu Pendampingan'];

  const tones: Record<ParticipantSegmentLevel, ParticipantSegment['tone']> = {
    Unggul: 'success',
    Berkembang: 'primary',
    'Perlu Pendampingan': 'warning',
  };

  const clusterToLabel = new Map(ordered.map((cluster, idx) => [cluster, labels[idx]]));

  return new Map(
    points.map((p, idx) => {
      const level = clusterToLabel.get(assignments[idx]) ?? 'Berkembang';
      return [
        p.studentName,
        {
          studentName: p.studentName,
          level,
          tone: tones[level],
          avgScore: Math.round(p.avgScore * 10) / 10,
          sessionCount: p.sessionCount,
          manualRate: Math.round(p.manualRate * 100),
        },
      ];
    }),
  );
}
