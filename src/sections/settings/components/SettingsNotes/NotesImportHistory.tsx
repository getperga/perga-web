import { useEffect, useState } from 'react';

import { getNotesImports, type NotesImportHistoryDTO } from '@api/notes';
import { Icon } from '@common/components/Icon';
import { formatDateForDisplay } from '@common/utils/date_utils';
import { pluralize } from '@common/utils/string_utils';

const PAGE_SIZE = 10;

const ImportResult = ({ result }: { result: NotesImportHistoryDTO }) => {
  const { filename, file_count, created_dt, imported_count, error_count, errors } = result;
  const createdDate = new Date(created_dt);
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-medium [overflow-wrap:anywhere]">
          {filename || 'Import'}
          {file_count > 1 && ` + ${file_count - 1} more`}
        </span>
        <time dateTime={created_dt} className="text-xs text-text-muted">
          {formatDateForDisplay(createdDate, true)} ·{' '}
          {createdDate.toLocaleTimeString(undefined, { timeStyle: 'short' })}
        </time>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span>
          {imported_count} {pluralize(imported_count, 'note')} imported
        </span>
        {error_count === 0 && <span className="text-text-muted">0 errors</span>}
      </div>
      {error_count > 0 && (
        <details className="group mt-1">
          <summary className="flex cursor-pointer list-none items-center font-medium underline decoration-dashed underline-offset-4 [&::-webkit-details-marker]:hidden">
            <Icon
              name="rightChevron"
              size={16}
              className="mr-0.5 transition-transform group-open:rotate-90"
            />
            {error_count} {pluralize(error_count, 'error')}
          </summary>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pl-4.5 [overflow-wrap:anywhere]">
            {errors.map((error, index) => {
              return (
                <li key={index}>
                  <div className="font-medium">{error.path}</div>
                  <div className="text-text-muted">{error.message}</div>
                </li>
              );
            })}
          </ul>
          {error_count > errors.length && <p>Showing the first {errors.length} errors.</p>}
        </details>
      )}
    </li>
  );
};

export const NotesImportHistory = () => {
  const [imports, setImports] = useState<NotesImportHistoryDTO[]>([]);
  const [beforeId, setBeforeId] = useState<number>();
  const [retryCount, setRetryCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const loadImports = async () => {
      try {
        const { data } = await getNotesImports(PAGE_SIZE + 1, controller.signal, beforeId);
        if (controller.signal.aborted) {
          return;
        }
        setImports((previous) => {
          return [...previous, ...data.slice(0, PAGE_SIZE)];
        });
        setHasMore(data.length > PAGE_SIZE);
      } catch {
        if (!controller.signal.aborted) {
          setHasError(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };
    void loadImports();
    return () => {
      controller.abort();
    };
  }, [beforeId, retryCount]);

  const loadNextPage = () => {
    setIsLoading(true);
    if (hasError) {
      setHasError(false);
      setRetryCount((count) => {
        return count + 1;
      });
      return;
    }
    setBeforeId(imports[imports.length - 1].id);
  };

  if (!imports.length && !hasError) {
    return null;
  }

  return (
    <div className="mt-12 space-y-3 text-sm" aria-live="polite">
      {imports.length > 0 && (
        <ol aria-label="Import History" className="space-y-8">
          {imports.map((result) => {
            return <ImportResult key={result.id} result={result} />;
          })}
        </ol>
      )}
      {isLoading && <p className="text-text-muted">Loading imports…</p>}
      {hasError && <p>Could not load import history.</p>}
      {!isLoading && (hasMore || hasError) && (
        <button
          type="button"
          className="mt-8 block cursor-pointer py-2 underline decoration-dashed underline-offset-4"
          onClick={loadNextPage}
        >
          {hasError ? 'Try again' : 'Show older imports'}
        </button>
      )}
    </div>
  );
};
