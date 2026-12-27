// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FilePreviewModal from './FilePreviewModal';

vi.mock('@/shared/utils/fileDownload', () => ({
  fetchFileBlob: () => new Promise(() => {}),
  downloadFile: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function open() {
  const onClose = vi.fn();
  const { container } = render(
    <FilePreviewModal
      fileKey="k"
      fileName="見本.pdf"
      endpoint="circulars"
      onClose={onClose}
    />
  );
  return { onClose, container };
}

it('背景を押すと閉じる。背景は読み上げと Tab の対象にしない', () => {
  const { onClose, container } = open();
  expect(screen.getAllByRole('button', { name: '閉じる' })).toHaveLength(1);
  const backdrop = container.querySelector('button[aria-hidden="true"]')!;
  expect(backdrop.getAttribute('tabindex')).toBe('-1');
  fireEvent.click(backdrop);
  vi.advanceTimersByTime(300);
  expect(onClose).toHaveBeenCalledOnce();
});

it('Escape キーで閉じる', () => {
  const { onClose } = open();
  fireEvent.keyDown(document, { key: 'Escape' });
  vi.advanceTimersByTime(300);
  expect(onClose).toHaveBeenCalledOnce();
});
