import { BadRequestException } from '@nestjs/common';

export type InstitutionPeriod = 'month' | 'quarter' | 'year';

export interface InstitutionPeriodBucket {
  key: string;
  label: string;
  start: Date;
  end: Date;
}
export function institutionPeriodBuckets(period: InstitutionPeriod): InstitutionPeriodBucket[] {
  const now = new Date();
  const count = period === 'month' ? 12 : period === 'quarter' ? 8 : 5;
  const buckets: InstitutionPeriodBucket[] = [];

  for (let index = count - 1; index >= 0; index -= 1) {
    let start: Date;
    let end: Date;
    if (period === 'month') {
      start = new Date(now.getFullYear(), now.getMonth() - index, 1);
      end = new Date(now.getFullYear(), now.getMonth() - index + 1, 0, 23, 59, 59, 999);
      buckets.push({
        key: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
        label: start.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }),
        start,
        end,
      });
    } else if (period === 'quarter') {
      const currentQuarter = Math.floor(now.getMonth() / 3);
      const quarterOffset = index;
      const quarterStartMonth = currentQuarter * 3 - quarterOffset * 3;
      start = new Date(now.getFullYear(), quarterStartMonth, 1);
      end = new Date(start.getFullYear(), start.getMonth() + 3, 0, 23, 59, 59, 999);
      buckets.push({
        key: `${start.getFullYear()}-T${Math.floor(start.getMonth() / 3) + 1}`,
        label: `${start.getFullYear()} - T${Math.floor(start.getMonth() / 3) + 1}`,
        start,
        end,
      });
    } else {
      start = new Date(now.getFullYear() - index, 0, 1);
      end = new Date(now.getFullYear() - index, 11, 31, 23, 59, 59, 999);
      buckets.push({
        key: String(start.getFullYear()),
        label: String(start.getFullYear()),
        start,
        end,
      });
    }
  }

  return buckets;
}

export function parseInstitutionPeriod(value?: string): InstitutionPeriod {
  if (!value || value === 'month') return 'month';
  if (value === 'quarter' || value === 'year') return value;
  throw new BadRequestException('Période invalide');
}

