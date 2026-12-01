import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET() {
  try {
    const db = getSupabaseAdmin();
    const { error } = await db.from('saved_showings').select('id').limit(1);
    if (error) throw error;
    return NextResponse.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: err instanceof Error ? err.message : 'Database check failed',
      },
      { status: 500 }
    );
  }
}
