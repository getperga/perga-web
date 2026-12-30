import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingsNotes } from './SettingsNotes';

const mocks = vi.hoisted(() => {
  return {
    getNotesImports: vi.fn(),
    handleImportNotes: vi.fn(),
    showToast: vi.fn(),
    showError: vi.fn(),
  };
});

vi.mock('@api/notes', () => {
  return { getNotesImports: mocks.getNotesImports };
});
vi.mock('@notes/context', () => {
  return {
    useNotes: () => {
      return mocks;
    },
  };
});
vi.mock('@common/contexts/toast/useToast', () => {
  return {
    useToast: () => {
      return mocks;
    },
  };
});

const result = {
  id: 12,
  created_dt: '2026-12-29T11:00:00Z',
  filename: 'Work.zip',
  file_count: 1,
  imported_count: 3,
  error_count: 1,
  errors: [
    { path: 'draft.txt', message: 'Cannot read this file. Save it as UTF-8 and try again.' },
  ],
};

describe('Notes import history', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('refreshes after a partial import and displays the file and reason', async () => {
    mocks.getNotesImports
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [result] });
    mocks.handleImportNotes.mockResolvedValue(result);
    await act(async () => {
      render(<SettingsNotes />);
    });
    expect(screen.queryByText('No imports yet.')).toBeNull();
    expect(screen.queryByText('Import History')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    const file = new File(['notes'], 'Work.zip');
    fireEvent.change(screen.getByLabelText('Select Files'), { target: { files: [file] } });
    const importSection = screen.getByRole('group', { name: 'Import Notes' });
    const history = await within(importSection).findByRole('list', { name: 'Import History' });
    expect(within(history).getByText('Work.zip')).toBeVisible();
    expect(mocks.handleImportNotes).toHaveBeenCalledWith([file]);
    expect(mocks.showToast).toHaveBeenCalledWith(
      expect.stringContaining('3 notes with 1 error'),
      'warning',
    );
    expect(screen.getByText('3 notes imported')).toBeVisible();
    fireEvent.click(screen.getByText('1 error'));
    expect(screen.getByText('draft.txt')).toBeVisible();
    expect(
      screen.getByText('Cannot read this file. Save it as UTF-8 and try again.'),
    ).toBeVisible();
  });

  it('also refreshes after a rejected import', async () => {
    mocks.getNotesImports
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [{ ...result, imported_count: 0 }] });
    mocks.handleImportNotes.mockRejectedValue(new Error('400'));
    await act(async () => {
      render(<SettingsNotes />);
    });
    fireEvent.change(screen.getByLabelText('Select Files'), {
      target: { files: [new File([], 'Work.zip')] },
    });
    await screen.findByText('0 notes imported');
    expect(mocks.showError).toHaveBeenCalled();
  });

  it('explains size limits even if the server rejected the upload before recording it', async () => {
    mocks.getNotesImports.mockResolvedValue({ data: [] });
    mocks.handleImportNotes.mockRejectedValue({ isAxiosError: true, response: { status: 413 } });
    await act(async () => {
      render(<SettingsNotes />);
    });
    fireEvent.change(screen.getByLabelText('Select Files'), {
      target: { files: [new File([], 'Work.zip')] },
    });
    await waitFor(() => {
      expect(mocks.getNotesImports).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('list')).toBeNull();
    expect(mocks.showError).toHaveBeenCalledWith(expect.stringContaining('smaller upload'));
  });

  it('retries and loads older imports without losing the current page', async () => {
    const data = Array.from({ length: 11 }, (_, index) => {
      return {
        ...result,
        id: 12 - index,
        filename: `Work${index}.zip`,
        errors: [],
        error_count: 0,
      };
    });
    mocks.getNotesImports
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({ data })
      .mockResolvedValueOnce({ data: data.slice(-1) });
    render(<SettingsNotes />);
    fireEvent.click(await screen.findByText('Try again'));
    fireEvent.click(await screen.findByText('Show older imports'));
    await screen.findByText('Work10.zip');
    expect(screen.getByText('Work0.zip')).toBeVisible();
    expect(mocks.getNotesImports).toHaveBeenLastCalledWith(11, expect.any(AbortSignal), 3);
    expect(screen.queryByText('Show older imports')).toBeNull();
  });
});
