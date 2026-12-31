import { radioMetadataResponse } from '@/lib/radio.server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return radioMetadataResponse();
}
