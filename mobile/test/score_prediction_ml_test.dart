import 'package:flutter_test/flutter_test.dart';
import 'package:ruanguji_mobile/ml/score_prediction_ml.dart';

void main() {
  test('predictNextScore computes upward trend accurately', () {
    final res = predictNextScore([60, 70, 80]);
    expect(res, isNotNull);
    expect(res!.predictedScore, 90.0);
    expect(res.slope, 10.0);
    expect(res.trend, 'Naik');
    expect(res.rSquared, 1.0);
  });

  test('predictNextScore returns null when fewer than 2 scores', () {
    expect(predictNextScore([75]), isNull);
  });
}
