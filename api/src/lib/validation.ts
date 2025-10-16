import { z } from 'zod';

// Contact input schema; we validate and coerce as needed
export const contactCreateSchema = z.object({
  contactId: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional().default(''),
  tags: z.array(z.string()).optional().default([]),
});

export const contactUpdateSchema = z.object({
  contactId: z.string().min(1),
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  tags: z.array(z.string()).optional(),
  version: z.number().int().positive(), // optimistic concurrency control
});

export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>;

// Deal input schemas
export const dealCreateSchema = z.object({
  // Allow server to generate dealId when not provided
  dealId: z.string().min(1).optional(),
  title: z.string().min(1),
  stage: z.string().min(1),
  status: z.string().min(1),
  // dueAt should be an ISO date string for proper sorting in GSI2SK
  dueAt: z.string().datetime().optional(),
  contactId: z.string().min(1).optional(),
  value: z.number().finite().optional().default(0),
  tags: z.array(z.string()).optional().default([]),
});

export const dealUpdateSchema = z.object({
  dealId: z.string().min(1),
  version: z.number().int().positive(),
  title: z.string().min(1).optional(),
  stage: z.string().min(1).optional(),
  status: z.string().min(1).optional(),
  dueAt: z.string().datetime().optional(),
  contactId: z.string().min(1).nullable().optional(),
  value: z.number().finite().optional(),
  tags: z.array(z.string()).optional(),
});

export type DealCreateInput = z.infer<typeof dealCreateSchema>;
export type DealUpdateInput = z.infer<typeof dealUpdateSchema>;


