import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';

const DOCUMENT_TITLES = {
  'privacy-policy': 'Privacy Policy',
  terms: 'Terms of Service',
  'risk-disclosure': 'Risk Disclosure'
};

const LegalNotice = ({ documentType: providedDocumentType }) => {
  const { documentType: routeDocumentType } = useParams();
  const documentType = providedDocumentType || routeDocumentType;
  const title = DOCUMENT_TITLES[documentType] || 'Legal Information';
  const mailto = `mailto:Info@Investrade.Pk?subject=${encodeURIComponent(`Request for ${title}`)}`;

  return (
    <main className="min-h-[65vh] bg-[#050806] px-4 py-24 text-white sm:px-6">
      <article className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-white/[0.035] p-6 shadow-2xl backdrop-blur-xl sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-lime-300">Legal information</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-gray-300 sm:text-base">
          The current official {title.toLowerCase()} has not been published on this page yet.
          Please contact Investrade to request the latest document.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={mailto}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 py-3 text-sm font-bold text-black transition hover:bg-lime-200"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            Request the document
          </a>
          <Link
            to="/home"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-gray-200 transition hover:bg-white/[0.06]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </article>
    </main>
  );
};

export default LegalNotice;
