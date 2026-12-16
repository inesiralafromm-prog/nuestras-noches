import { describe, expect, it } from 'vitest';
import { medsIcs, type Med } from '../src/lib/health';
const m = (o: Partial<Med>): Med => ({ id: 'a', name: 'Vitamina D', dose: '8 gotas', times: ['10:00'], active: true, startDate: '2026-12-16', createdAt: 0, ...o });
describe('medsIcs', () => {
  it('agrupa por horario con alarma diaria', () => {
    const s = medsIcs([m({}), m({ id: 'b', name: 'Hierro', dose: '1 ml' }), m({ id: 'c', active: false, times: ['20:00'] })], '2026-12-17');
    expect(s.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(s).toContain('DTSTART:20261217T100000');
    expect(s).toContain('RRULE:FREQ=DAILY\r\n');
    expect(s).toContain('Vitamina D (8 gotas) y Hierro (1 ml)');
    expect(s).toContain('TRIGGER:PT0M');
  });
  it('respeta la fecha de fin', () => {
    expect(medsIcs([m({ endDate: '2027-01-10' })], '2026-12-17')).toContain('UNTIL=20270110T235959');
  });
});
