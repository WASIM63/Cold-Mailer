import { initDB, resetSentStatus, sanitizeDbError } from '@/lib/db';
import { verifyAuth } from '@/lib/auth';
import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const { user, error: authError } = await verifyAuth(req);
    if (authError || !user) {
      return NextResponse.json({ ok: false, error: authError || 'Unauthorized' }, { status: 401 });
    }

    await initDB();
    await resetSentStatus(user.id);
    return NextResponse.json({ ok: true, message: 'All sent records cleared for your account. You can now re-send to everyone.' });
  } catch (err) {
    return NextResponse.json({ ok: false, error: sanitizeDbError(err) }, { status: 500 });
  }
}
