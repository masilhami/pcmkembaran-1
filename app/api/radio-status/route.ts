import { NextResponse } from 'next/server';
import { currentRadio } from '@/lib/radio.server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const meta = await currentRadio();
  return NextResponse.json({
    ...meta, live: meta.active, trackOffset: meta.elapsed_seconds
  }, {headers: {'Cache-Control':'no-store, max-age=0'}});
}
