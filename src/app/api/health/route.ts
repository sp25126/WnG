import { createHealthHandler } from '@/lib/handlers';
import { defaultLeadsRepository } from '@/lib/leads-repo';

const handler = createHealthHandler(defaultLeadsRepository);

export const GET = handler.GET;
