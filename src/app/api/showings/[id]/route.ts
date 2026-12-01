import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteShowing } from '@/lib/showings-repo';

const uuidSchema = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parsed = uuidSchema.safeParse(id);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid showing ID.' }, { status: 400 });
    }

    await deleteShowing(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/showings error]', err);
    return NextResponse.json(
      { error: 'Unable to remove showing.' },
      { status: 500 }
    );
  }
}
