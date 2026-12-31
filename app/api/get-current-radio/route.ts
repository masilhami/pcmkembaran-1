import { radioMetadataResponse } from '@/lib/radio.server';

// Keep legacy callers consistent with the main radio API.
export const dynamic = 'force-dynamic';

export async function GET() {
  return radioMetadataResponse();
}
