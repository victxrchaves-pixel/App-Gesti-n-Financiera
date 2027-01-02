import { describe, expect, it } from 'vitest';
import { mesesPeriodo, palabraPeriodo, siguienteRenovacion } from './subscriptions';

describe('recurrentes cada 2 meses', () => {
  it('el siguiente cargo es dos meses después y respeta el día', () => {
    expect(mesesPeriodo('bimestral')).toBe(2);
    expect(siguienteRenovacion({ proximaFecha: '2026-12-31', periodo: 'bimestral', diaCobro: 31 })).toBe('2027-02-28');
    expect(palabraPeriodo('bimestral')).toBe('2 meses');
  });
});
