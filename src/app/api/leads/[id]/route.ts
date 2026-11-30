import { createLeadByIdHandlers } from '@/lib/handlers';
import { defaultLeadsRepository } from '@/lib/leads-repo';

const handlers = createLeadByIdHandlers(defaultLeadsRepository);

export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
