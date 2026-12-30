import { isAxiosError } from 'axios';

import type { NotesImportResponseDTO } from '@api/notes';
import { pluralize } from '@common/utils/string_utils';

export const formatImportResult = ({ imported_count, error_count }: NotesImportResponseDTO) => {
  const result = `Imported ${imported_count} ${pluralize(imported_count, 'note')}`;
  if (!error_count) {
    return `${result}.`;
  }
  return `${result} with ${error_count} ${pluralize(error_count, 'error')}. See Settings → Notes for details.`;
};

export const formatImportFailure = (error: unknown) => {
  if (isAxiosError(error) && error.response?.status === 413) {
    return 'This import exceeds a size or file count limit. Try a smaller upload.';
  }
  if (isAxiosError(error) && !error.response) {
    return 'Could not confirm the import. Check Settings → Notes before trying again.';
  }
  return 'Could not import notes. Check the import history in Settings → Notes.';
};
