import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthenticatedShell } from '../components/AuthenticatedShell';
import { ModuleDetailView } from '../components/learning/ModuleDetailView';

export function ModuleViewerPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const moduleId = searchParams.get('id') || '';

  return (
    <AuthenticatedShell pageTitle="Learning Module">
      <div className="max-w-6xl mx-auto">
        {!moduleId ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            Select a learning module from{' '}
            <Link to="/modules" className="text-teal-700 dark:text-teal-400 font-medium underline">
              Learning Modules
            </Link>{' '}
            to view its curriculum subtopics.
          </div>
        ) : (
          <ModuleDetailView
            moduleId={moduleId}
            onBackToModules={() => navigate('/modules')}
            onTakeQuiz={(id) => navigate(`/module-quiz?id=${encodeURIComponent(id)}`)}
          />
        )}
      </div>
    </AuthenticatedShell>
  );
}
