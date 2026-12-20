import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  token: 'old' as string | null,
  refresh: vi.fn<() => Promise<boolean>>(),
}));

vi.mock('@/shared/utils/auth', () => ({
  getToken: () => auth.token,
  silentRefresh: auth.refresh,
}));

import {
  OFFICE_AUTH_EXPIRED_MESSAGE,
  OfficeAuthExpiredError,
  OfficeInputError,
  createParkingReservation,
  fetchOfficeMe,
  fetchOfficeUnits,
  officeLoadErrorMessage,
} from './officeRepository';

const fetchMock = vi.fn<typeof fetch>();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function sentTokens(): string[] {
  return fetchMock.mock.calls.map(
    ([, init]) => (init?.headers as Record<string, string>).Authorization ?? ''
  );
}

beforeEach(() => {
  auth.token = 'old';
  auth.refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestOfficeApi の 401', () => {
  it('トークンを更新して、同じ呼び出しを新しいトークンでやり直す', async () => {
    auth.refresh.mockImplementation(async () => {
      auth.token = 'new';
      return true;
    });
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'Invalid token' }))
      .mockResolvedValueOnce(json(201, { id: '7', amount: 300 }));

    const result = await createParkingReservation({
      parking: '広場-1',
    } as never);

    expect(result).toEqual({ id: '7', amount: 300 });
    expect(sentTokens()).toEqual(['Bearer old', 'Bearer new']);
    // 書き込みでも、同じ本文で送り直す
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      fetchMock.mock.calls[0][1]?.body
    );
  });

  it('更新できなければ、ログインし直すよう伝える', async () => {
    auth.refresh.mockResolvedValue(false);
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Invalid token' }));

    const error = await fetchOfficeMe().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(OfficeAuthExpiredError);
    expect(error).toBeInstanceOf(OfficeInputError);
    expect((error as OfficeInputError).messages).toEqual([
      OFFICE_AUTH_EXPIRED_MESSAGE,
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('更新したあとも 401 なら、やり直しは一度だけ', async () => {
    auth.refresh.mockImplementation(async () => {
      auth.token = 'new';
      return true;
    });
    fetchMock.mockResolvedValue(json(401, { error: 'Invalid token' }));

    await expect(fetchOfficeMe()).rejects.toBeInstanceOf(
      OfficeAuthExpiredError
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refresh).toHaveBeenCalledTimes(1);
  });

  it('同時に 401 になっても、トークンの更新は 1 回', async () => {
    let finish: (ok: boolean) => void = () => {};
    auth.refresh.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          finish = (ok) => {
            auth.token = 'new';
            resolve(ok);
          };
        })
    );
    fetchMock.mockImplementation(async (_url, init) =>
      (init?.headers as Record<string, string>).Authorization === 'Bearer old'
        ? json(401, {})
        : json(200, { units: [] })
    );

    const both = Promise.all([fetchOfficeUnits(), fetchOfficeUnits()]);
    await vi.waitFor(() => expect(auth.refresh).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    finish(true);
    await both;

    expect(auth.refresh).toHaveBeenCalledTimes(1);
  });

  it('トークンがなければ、送らずにログインし直すよう伝える', async () => {
    auth.token = null;
    await expect(fetchOfficeMe()).rejects.toBeInstanceOf(
      OfficeAuthExpiredError
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('401 でなければ更新しない', async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, { error: 'invalid', messages: ['終了が開始より前です'] })
    );
    const error = await fetchOfficeMe().catch((e: unknown) => e);
    expect((error as OfficeInputError).messages).toEqual([
      '終了が開始より前です',
    ]);
    expect(error).not.toBeInstanceOf(OfficeAuthExpiredError);
    expect(auth.refresh).not.toHaveBeenCalled();
  });
});

describe('officeLoadErrorMessage', () => {
  it('期限切れならそう伝え、ほかは画面のことば', () => {
    expect(officeLoadErrorMessage(new OfficeAuthExpiredError(), 'x')).toBe(
      OFFICE_AUTH_EXPIRED_MESSAGE
    );
    expect(officeLoadErrorMessage(new Error('boom'), 'x')).toBe('x');
  });
});
