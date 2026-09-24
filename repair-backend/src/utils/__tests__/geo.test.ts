import { haversineDistanceKm } from '../geo';

describe('haversineDistanceKm', () => {
  it('returns 0 for identical coordinates', () => {
    expect(haversineDistanceKm(18.5204, 73.8567, 18.5204, 73.8567)).toBe(0);
  });

  it('computes a known distance accurately (Pune to Mumbai, ~120km)', () => {
    // Pune: 18.5204, 73.8567 — Mumbai: 19.0760, 72.8777
    const distance = haversineDistanceKm(18.5204, 73.8567, 19.076, 72.8777);
    expect(distance).toBeGreaterThan(110);
    expect(distance).toBeLessThan(135);
  });

  it('computes a known distance accurately (Delhi to Jaipur, ~240-280km)', () => {
    // Delhi: 28.6139, 77.2090 — Jaipur: 26.9124, 75.7873
    const distance = haversineDistanceKm(28.6139, 77.209, 26.9124, 75.7873);
    expect(distance).toBeGreaterThan(230);
    expect(distance).toBeLessThan(280);
  });

  it('is symmetric — distance(A,B) === distance(B,A)', () => {
    const ab = haversineDistanceKm(18.5204, 73.8567, 19.076, 72.8777);
    const ba = haversineDistanceKm(19.076, 72.8777, 18.5204, 73.8567);
    expect(ab).toBeCloseTo(ba, 10);
  });

  it('handles antipodal-ish large distances without throwing', () => {
    expect(() => haversineDistanceKm(0, 0, 0, 180)).not.toThrow();
  });
});
