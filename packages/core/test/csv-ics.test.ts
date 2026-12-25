import { describe, expect, it } from 'vitest';
import { readCsvRecords, remindersIcs, toCsv } from '../src';

describe('CSV import and calendar file', () => {
  it('reads our own export and Kira’s, skipping what it cannot read', () => {
    const ours = toCsv([['Date', 'Type', 'Amount (RM)', 'Category', 'Shop', 'Paid with', 'Note'], ['2026-12-01', 'expense', '12.50', 'Food', 'A, B "C"', 'Cash', 'x\ny']]);
    expect(readCsvRecords('\uFEFF' + ours).records[0]).toMatchObject({ amount: '12.50', shop: 'A, B "C"', note: 'x\ny' });
    const kira = readCsvRecords('date,type,category,amount,note\n2026-12-02,income,Income,100,\n2026-02-30,expense,Food,5,\n2026-12-02,expense,Food,abc,');
    expect([kira.records.length, kira.skipped, kira.records[0]!.type]).toEqual([1, 2, 'income']);
    expect(() => readCsvRecords('a,b\n1,2')).toThrow(/Date column/);
  });
  it('writes all-day events with an alarm and escaped text', () => {
    const ics = remindersIcs([{ date: '2026-12-31', hour: 9, title: 'Car; loan', body: 'RM 1,000' }], '2026-12-25');
    expect(ics).toContain('SUMMARY:Car\\; loan: RM 1\\,000');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('TRIGGER:PT9H');
  });
});
