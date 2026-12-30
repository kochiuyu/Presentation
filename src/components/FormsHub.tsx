import { ExternalLink, QrCode, Star, Copy, Check, Link2 } from 'lucide-react';
import { useCopyLink } from '../utils/useCopyLink';

interface FormsHubProps {
  peerEvalUrl: string;
  onOpenQr: (title: string, url: string) => void;
}

export function FormsHub({ peerEvalUrl, onOpenQr }: FormsHubProps) {
  const { copied, denied, copy } = useCopyLink(peerEvalUrl);
  return (
    <section aria-labelledby="evaluation-heading" className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-xl md:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="evaluation-heading" className="flex items-center gap-2 text-lg font-bold text-white">
          <Star className="h-5 w-5 shrink-0 text-indigo-400" aria-hidden /> Peer evaluation
        </h2>
        <a href="#peer-form-url" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-indigo-300 hover:bg-slate-800">
          <Link2 className="h-4 w-4" aria-hidden /> {peerEvalUrl ? 'Edit link' : 'Add link'}
        </a>
      </div>
      {peerEvalUrl ? (
        <>
          <p className="mt-3 text-sm text-slate-300">Show the form QR for students to scan. You can also open it from projector view.</p>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2">
            <a className="min-w-0 truncate text-sm font-medium text-indigo-300 underline" href={peerEvalUrl}
              target="_blank" rel="noopener noreferrer" title={peerEvalUrl}>{peerEvalUrl}</a>
            <button type="button" onClick={copy} className="inline-flex min-h-8 shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-200" aria-live="polite">
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          {denied && <p role="status" className="mt-2 break-all text-xs text-amber-300">Select and copy this link manually. {peerEvalUrl}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => onOpenQr('Student Peer Evaluation Form', peerEvalUrl)}
              className="flex min-h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500">
              <QrCode className="h-4 w-4" aria-hidden /> Project QR Code
            </button>
            <a className="flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              href={peerEvalUrl} target="_blank" rel="noopener noreferrer">
              Open form <ExternalLink className="h-4 w-4" aria-hidden />
            </a>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          Add an evaluation form link to share a QR code with students. You can run the class without a form.
        </p>
      )}
    </section>
  );
}
