import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { performAppRefreshAndUpdate } from '../utils/appRefresh';

interface AppRefreshButtonProps {
  className?: string;
}

export function AppRefreshButton({ className = '' }: AppRefreshButtonProps) {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await performAppRefreshAndUpdate();
    } finally {
      // Fallback reset in case reload is blocked in embedded environments
      setRefreshing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleRefresh()}
      disabled={refreshing}
      aria-label="Refresh and update app"
      aria-busy={refreshing}
      title="Refresh & Update App"
      className={`app-press inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-teal-600 dark:hover:border-teal-500 disabled:opacity-70 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 cursor-pointer shrink-0 ${className}`}
    >
      <RefreshCw
        className={`w-4 h-4 text-teal-700 dark:text-teal-400 ${refreshing ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
    </button>
  );
}
