import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { ModuleQuizRunner } from '../components/learning/ModuleQuizRunner';

export function ModuleQuizPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const moduleId = searchParams.get('id') || '';

  return (
    <AuthenticatedShell pageTitle="Module Quiz">
      {!moduleId ? (
        <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          Select a module first from{' '}
          <Link to="/modules" className="text-teal-700 dark:text-teal-400 font-medium underline">
            Learning Modules
          </Link>
          .
        </div>
      ) : (
        <ModuleQuizRunner
          moduleId={moduleId}
          onBackToModule={() => navigate(`/module-viewer?id=${encodeURIComponent(moduleId)}`)}
        />
      )}
    </AuthenticatedShell>
  );
}
