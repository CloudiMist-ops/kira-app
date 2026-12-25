import { z } from 'zod';
import { isValidDate } from './dates';
import { toSen } from './money';

export const transactionForm = z.object({
  type: z.enum(['expense', 'income']),
  amount: z.string().refine((v) => (toSen(v) ?? 0) > 0, 'Enter an amount like 24.90'),
  occurredOn: z.string().refine(isValidDate, 'Enter a date like 2026-12-25'),
  merchant: z.string().trim().max(120),
  note: z.string().trim().max(500),
  categoryId: z.string().uuid().nullable(),
  paymentMethodId: z.string().uuid().nullable(),
  shared: z.boolean(),
}).refine((v) => v.type === 'income' || v.categoryId !== null, { path: ['categoryId'], message: 'Choose a category' });
export type TransactionForm = z.infer<typeof transactionForm>;

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email');
// Same rule as Supabase (Authentication → Email): change both together, or sign-up is refused by the server.
export const PASSWORD_RULE = 'At least 10 characters, with an upper case letter, a lower case letter, a number and a symbol like ! or #';
const SYMBOL = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/;
export const passwordSchema = z.string().min(10, 'Use at least 10 characters').max(72, 'Use 72 characters or fewer')
  .regex(/[a-z]/, 'Add a lower case letter').regex(/[A-Z]/, 'Add an upper case letter').regex(/[0-9]/, 'Add a number').regex(SYMBOL, 'Add a symbol like ! or #');
