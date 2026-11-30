import { createLeadsHandlers } from '@/lib/handlers';
import { defaultLeadsRepository } from '@/lib/leads-repo';

const handlers = createLeadsHandlers(defaultLeadsRepository);

export const POST = handlers.POST;
export const GET = handlers.GET;
