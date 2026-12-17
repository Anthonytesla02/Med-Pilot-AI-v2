import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#F6F8F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
        <div className="flex justify-center mb-4">
          <BrandMark className="w-9 h-9" />
        </div>
        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
          <FileQuestion className="w-6 h-6" aria-hidden="true" />
        </div>
        <p className="mt-4 text-xs font-mono text-slate-500 dark:text-slate-400">404</p>
        <h1 className="mt-1 font-display font-bold text-2xl text-slate-900 dark:text-white">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          The clinical route you requested does not exist on Med Pilot AI.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
          >
            Landing Page
          </Link>
          <Link
            to="/chat"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Open Chat
          </Link>
        </div>
      </div>
    </div>
  );
}
