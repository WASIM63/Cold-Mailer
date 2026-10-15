import { initDB, getAllConfig, setConfig, sanitizeDbError } from '@/lib/db';
import { verifyAuth } from '@/lib/auth';
import { NextResponse } from 'next/server';

export async function GET(req) {
  try {
    const { user, error: authError } = await verifyAuth(req);
    if (authError || !user) {
      return NextResponse.json({ ok: false, error: authError || 'Unauthorized' }, { status: 401 });
    }

    await initDB();
    const config = await getAllConfig(user.id);
    // Never expose the full password - just indicate if it's set
    if (config.smtpPass) config.smtpPassSet = 'true';
    delete config.smtpPass;
    return NextResponse.json({ ok: true, config, user: { id: user.id, email: user.email } });
  } catch (err) {
    return NextResponse.json({ ok: false, error: sanitizeDbError(err) }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error: authError } = await verifyAuth(req);
    if (authError || !user) {
      return NextResponse.json({ ok: false, error: authError || 'Unauthorized' }, { status: 401 });
    }

    await initDB();
    const body = await req.json();
    const allowed = ['smtpUser', 'smtpPass', 'senderName', 'delayMs', 'dailyLimit', 'subjectTemplate', 'bodyTemplate'];
    for (const key of allowed) {
      if (key in body && body[key] !== undefined && body[key] !== null) {
        // If smtpPass is empty string, keep existing
        if (key === 'smtpPass' && body[key] === '') continue;
        await setConfig(user.id, key, String(body[key]));
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ ok: false, error: sanitizeDbError(err) }, { status: 500 });
  }
}
