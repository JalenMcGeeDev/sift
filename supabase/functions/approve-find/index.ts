// approve-find — Supabase Edge Function
//
// Allows an editor to approve or reject a find candidate.
// POST with JSON body: { "candidate_id": "uuid", "action": "approve" | "reject", "reason?": "string" }

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

import { createServiceClient, errorResponse, json } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { candidate_id, action, reason } = await req.json();

    if (!candidate_id || !['approve', 'reject'].includes(action)) {
      return errorResponse('Invalid request. Need candidate_id and action (approve/reject)', 400);
    }

    const supabase = createServiceClient();

    // Verify candidate exists and is pending
    const { data: candidate, error: fetchErr } = await supabase
      .from('find_candidates')
      .select('*')
      .eq('id', candidate_id)
      .single();

    if (fetchErr || !candidate) {
      return errorResponse('Candidate not found', 404);
    }

    if (candidate.status !== 'pending') {
      return errorResponse(`Candidate is already ${candidate.status}`, 400);
    }

    // When approving, verify the URL is still live and not a soft 404
    if (action === 'approve') {
      try {
        const urlRes = await fetch(candidate.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Find/1.0)' },
          redirect: 'follow',
        });
        if (!urlRes.ok) {
          return errorResponse(`URL returned HTTP ${urlRes.status} — cannot approve a dead link`, 400);
        }
        const html = await urlRes.text();
        const lower = html.toLowerCase();
        const titleMatch = lower.match(/<title[^>]*>([\s\S]*?)<\/title>/);
        const pageTitle = titleMatch?.[1]?.trim() ?? '';
        const deadSignals = [
          'page not found', '404', 'not found', 'no longer available',
          'content removed', 'page removed', 'does not exist',
        ];
        for (const signal of deadSignals) {
          if (pageTitle.includes(signal)) {
            return errorResponse(`Page appears dead (title contains "${signal}") — cannot approve`, 400);
          }
        }
      } catch {
        return errorResponse('Could not reach URL — cannot approve an unreachable link', 400);
      }
    }

    // Update status
    const update: Record<string, unknown> = {
      status: action === 'approve' ? 'approved' : 'rejected',
      reviewed_at: new Date().toISOString(),
    };

    if (action === 'reject' && reason) {
      update.rejection_reason = reason;
    }

    const { error: updateErr } = await supabase
      .from('find_candidates')
      .update(update)
      .eq('id', candidate_id);

    if (updateErr) throw updateErr;

    return json({
      message: `Candidate ${action}d`,
      candidate_id,
      title: candidate.title,
    });
  } catch (err) {
    console.error('Approve error:', err);
    return errorResponse(err instanceof Error ? err.message : 'Unknown error');
  }
});
