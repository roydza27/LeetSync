import GithubHandler, { parseGithubRepoInput } from '../handlers/GithubHandler';
import type { QuestionDifficulty } from '../types/Question';

describe('GithubHandler utility methods', () => {
  beforeEach(() => {
    (global as any).chrome = {
      storage: {
        sync: {
          get: jest.fn((keys: any, cb: any) => cb({})),
          clear: jest.fn(),
        },
      },
    };
  });

  it('returns correct file extension for a language', () => {
    const handler = new GithubHandler();
    expect(handler.getProblemExtension('Python')).toBe('.py');
    expect(handler.getProblemExtension('JavaScript')).toBe('.js');
  });

  it('returns correct difficulty color', () => {
    const handler = new GithubHandler();
    expect(handler.getDifficultyColor('Easy' as QuestionDifficulty)).toBe('brightgreen');
    expect(handler.getDifficultyColor('Medium' as QuestionDifficulty)).toBe('orange');
    expect(handler.getDifficultyColor('Hard' as QuestionDifficulty)).toBe('red');
  });

  it('creates a difficulty badge using the difficulty color', () => {
    const handler = new GithubHandler();
    const badge = handler.createDifficultyBadge('Medium' as QuestionDifficulty);
    expect(badge).toContain('img');
    expect(badge).toContain('Difficulty-Medium-orange');
  });

  it('loads token from storage', async () => {
    const handler = new GithubHandler();
    (global as any).chrome.storage.sync.get = jest.fn((keys: any, cb: any) => cb({ github_leetsync_token: 'abc' }));
    const token = await handler.loadTokenFromStorage();
    expect(token).toBe('abc');
  });

  it('returns empty string and clears storage when token missing', async () => {
    const clear = jest.fn();
    (global as any).chrome.storage.sync.get = jest.fn((keys: any, cb: any) => cb({}));
    (global as any).chrome.storage.sync.clear = clear;
    const handler = new GithubHandler();
    const token = await handler.loadTokenFromStorage();
    expect(token).toBe('');
    expect(clear).toHaveBeenCalled();
  });

  it('parses valid GitHub repository inputs and rejects invalid ones', () => {
    expect(parseGithubRepoInput('https://github.com/octocat/leet-code')).toEqual({
      owner: 'octocat',
      repo: 'leet-code',
    });
    expect(parseGithubRepoInput('https://github.com/octocat/leet-code.git/')).toEqual({
      owner: 'octocat',
      repo: 'leet-code',
    });
    expect(parseGithubRepoInput('octocat/leet-code')).toEqual({
      owner: 'octocat',
      repo: 'leet-code',
    });
    expect(parseGithubRepoInput('https://gitlab.com/octocat/leet-code')).toBeNull();
    expect(parseGithubRepoInput('invalid')).toBeNull();
  });

  it('authorizes a valid PAT and stores username without clearing unrelated data on failure', async () => {
    const setMock = jest.fn((_obj: any, cb?: () => void) => cb && cb());
    const clearMock = jest.fn();
    (global as any).chrome.storage.sync.set = setMock;
    (global as any).chrome.storage.sync.clear = clearMock;

    (global as any).fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, url: 'https://api.github.com/users/alice', login: 'alice' }),
    });

    const handler = new GithubHandler();
    const okRes = await handler.authorizeWithToken(' github_pat_123 ');
    expect(okRes.ok).toBe(true);
    expect(okRes.user?.login).toBe('alice');
    expect(setMock).toHaveBeenCalledWith(
      { github_leetsync_token: 'github_pat_123', github_username: 'alice' },
      expect.any(Function),
    );

    (global as any).fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Bad credentials' }),
    });

    const badRes = await handler.authorizeWithToken('bad_token');
    expect(badRes.ok).toBe(false);
    expect(badRes.error).toContain('Invalid or expired');
    expect(clearMock).not.toHaveBeenCalled();
  });

  it('verifies repository write access and rejects read-only PATs', async () => {
    (global as any).chrome.storage.sync.get = jest.fn((keys: any, cb: any) =>
      cb({ github_leetsync_token: 'github_pat_123' }),
    );
    (global as any).fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ permissions: { pull: true, push: false } }),
    });

    const handler = new GithubHandler();
    const readOnlyRes = await handler.verifyRepoAccess('https://github.com/alice/leet');
    expect(readOnlyRes.ok).toBe(false);
    expect(readOnlyRes.error).toContain('Contents: Read and write');

    (global as any).fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ permissions: { pull: true, push: true } }),
    });

    const writableRes = await handler.verifyRepoAccess('alice/leet');
    expect(writableRes).toEqual({ ok: true, owner: 'alice', repo: 'leet' });
  });
});
