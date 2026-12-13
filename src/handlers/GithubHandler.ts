import { QuestionDifficulty } from '../types/Question';
import { Submission } from '../types/Submission';

export interface ParsedRepoInput {
  owner: string;
  repo: string;
}

/** Parse a GitHub repository URL or `owner/repo` string into owner and repo name. */
export function parseGithubRepoInput(input: string): ParsedRepoInput | null {
  const trimmed = input.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  if (!trimmed) return null;

  let path = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (url.hostname.toLowerCase() !== 'github.com') return null;
      path = url.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
    } catch {
      return null;
    }
  }

  const parts = path.split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  const [owner, repo] = parts;
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    return null;
  }
  return { owner, repo };
}

type DistributionType = {
  percentile: string;
  value: number;
};

const languagesToExtensions: Record<string, string> = {
  Python: '.py',
  Python3: '.py',
  'C++': '.cpp',
  C: '.c',
  Java: '.java',
  'C#': '.cs',
  JavaScript: '.js',
  Javascript: '.js',
  Ruby: '.rb',
  Swift: '.swift',
  Go: '.go',
  Kotlin: '.kt',
  Scala: '.scala',
  Rust: '.rs',
  PHP: '.php',
  TypeScript: '.ts',
  MySQL: '.sql',
  'MS SQL Server': '.sql',
  Oracle: '.sql',
  PostgreSQL: '.sql',
  'C++14': '.cpp',
  'C++17': '.cpp',
  'C++11': '.cpp',
  'C++98': '.cpp',
  'C++03': '.cpp',
  'C++20': '.cpp',
  'C++1z': '.cpp',
  'C++1y': '.cpp',
  'C++1x': '.cpp',
  'C++1a': '.cpp',
  CPP: '.cpp',
  Dart: '.dart',
  Elixir: '.ex',
};
interface GithubUser {
  id: number;
  avatar_url?: string | null;
  url: string;
  login: string;
  /* other user data can be added here, but not needed for now */
}
export default class GithubHandler {
  base_url: string = 'https://api.github.com';
  private accessToken: string;
  private username: string;
  private repoOwner: string;
  private repo: string;
  private github_leetsync_subdirectory: string;

  constructor() {
    //fetch github_access_token, github_username, github_leetsync_repo from storage
    this.accessToken = '';
    this.username = '';
    this.repoOwner = '';
    this.repo = '';
    this.github_leetsync_subdirectory = '';

    chrome.storage.sync.get(
      [
        'github_leetsync_token',
        'github_username',
        'github_leetsync_owner',
        'github_leetsync_repo',
        'github_leetsync_subdirectory',
      ],
      (result) => {
        if (
          !result.github_leetsync_token ||
          !result.github_username ||
          !result.github_leetsync_repo
        ) {
          console.log('❌ GithubHandler: Missing Github Credentials');
        }
        this.accessToken = result['github_leetsync_token'] || '';
        this.username = result['github_username'] || '';
        this.repoOwner = result['github_leetsync_owner'] || result['github_username'] || '';
        this.repo = result['github_leetsync_repo'] || '';
        this.github_leetsync_subdirectory = result['github_leetsync_subdirectory'] || '';
      },
    );
  }

  private getAuthHeaders(token: string) {
    return {
      'Content-Type': 'application/json',
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  private async ensureCredentials(): Promise<boolean> {
    const result = await new Promise<Record<string, any>>((resolve) => {
      chrome.storage.sync.get(
        [
          'github_leetsync_token',
          'github_username',
          'github_leetsync_owner',
          'github_leetsync_repo',
          'github_leetsync_subdirectory',
        ],
        (data) => resolve(data || {}),
      );
    });
    this.accessToken = result['github_leetsync_token'] || '';
    this.username = result['github_username'] || '';
    this.repoOwner = result['github_leetsync_owner'] || result['github_username'] || '';
    this.repo = result['github_leetsync_repo'] || '';
    this.github_leetsync_subdirectory = result['github_leetsync_subdirectory'] || '';

    return Boolean(this.accessToken && this.repoOwner && this.repo);
  }

  async loadTokenFromStorage(): Promise<string> {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['github_leetsync_token'], (result) => {
        const token = result['github_leetsync_token'];
        if (!token) {
          console.log('No access token found.');
          chrome.storage.sync.clear();
          resolve('');
          return;
        }
        resolve(token);
      });
    });
  }

  /** Validate a GitHub Personal Access Token directly against api.github.com and store it locally. */
  async authorizeWithToken(
    token: string,
  ): Promise<{ ok: boolean; user?: GithubUser; error?: string }> {
    const trimmedToken = token.trim();
    if (!trimmedToken) {
      return { ok: false, error: 'Personal Access Token is required' };
    }

    try {
      const response = await fetch(`${this.base_url}/user`, {
        method: 'GET',
        headers: this.getAuthHeaders(trimmedToken),
      });
      const data = await response.json();

      if (!response.ok || !data?.login) {
        if (response.status === 401) {
          return { ok: false, error: 'Invalid or expired Personal Access Token' };
        }
        return { ok: false, error: data?.message || 'Unable to verify token with GitHub' };
      }

      await new Promise<void>((resolve) => {
        chrome.storage.sync.set(
          {
            github_leetsync_token: trimmedToken,
            github_username: data.login,
          },
          () => resolve(),
        );
      });

      this.accessToken = trimmedToken;
      this.username = data.login;
      return { ok: true, user: data };
    } catch {
      return { ok: false, error: 'Network error while contacting GitHub API' };
    }
  }

  async fetchGithubUser(token: string): Promise<GithubUser | null> {
    const result = await this.authorizeWithToken(token);
    return result.ok && result.user ? result.user : null;
  }

  /** Verify repository exists and the stored token has push (Contents read/write) access. */
  async verifyRepoAccess(
    repoInput: string,
  ): Promise<{ ok: boolean; owner?: string; repo?: string; error?: string }> {
    const parsed = parseGithubRepoInput(repoInput);
    if (!parsed) {
      return { ok: false, error: 'Enter a valid GitHub repository URL or owner/repo' };
    }

    const token = await this.loadTokenFromStorage();
    if (!token) {
      return { ok: false, error: 'GitHub token is missing. Please reconnect your token.' };
    }

    try {
      const response = await fetch(`${this.base_url}/repos/${parsed.owner}/${parsed.repo}`, {
        method: 'GET',
        headers: this.getAuthHeaders(token),
      });
      const result = await response.json();

      if (response.status === 404) {
        return {
          ok: false,
          error: 'Repository not found, or your token does not have access to it.',
        };
      }
      if (response.status === 401) {
        return { ok: false, error: 'GitHub token is invalid or expired.' };
      }
      if (!response.ok) {
        return { ok: false, error: result?.message || 'Could not access repository.' };
      }
      if (result?.permissions && result.permissions.push === false) {
        return {
          ok: false,
          error: 'Token has read-only access. Grant "Contents: Read and write" for this repo.',
        };
      }

      return { ok: true, owner: parsed.owner, repo: parsed.repo };
    } catch {
      return { ok: false, error: 'Network error while checking repository access' };
    }
  }

  async checkIfRepoExists(repo_name: string): Promise<boolean> {
    const result = await this.verifyRepoAccess(repo_name);
    return result.ok;
  }
  public getProblemExtension(lang: string) {
    return languagesToExtensions[lang];
  }

  /* Submissions Methods */
  async fileExists(path: string, fileName: string): Promise<string | null> {
    const owner = this.repoOwner || this.username;
    const url = `${this.base_url}/repos/${owner}/${this.repo}/contents/${path}/${fileName}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.getAuthHeaders(this.accessToken),
      });
      if (!response.ok) return null;
      const uploadedFile = await response.json();
      return uploadedFile?.sha ?? null;
    } catch (err) {
      console.log(err);
      return null;
    }
  }
  async upload(
    path: string,
    fileName: string,
    content: string,
    commitMessage: string,
  ): Promise<boolean> {
    const owner = this.repoOwner || this.username;
    const sha = await this.fileExists(path, fileName);
    //create a new file with the content
    const url = `${this.base_url}/repos/${owner}/${this.repo}/contents/${path}/${fileName}`;
    const data: { message: string; content: string; sha?: string } = {
      message: commitMessage,
      content: btoa(unescape(encodeURIComponent(content))),
      ...(sha ? { sha } : {}),
    };

    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: this.getAuthHeaders(this.accessToken),
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        console.error('❌ GithubHandler upload failed:', response.status, errBody?.message);
        return false;
      }
      return true;
    } catch (err) {
      console.log(err);
      return false;
    }
  }
  getDifficultyColor(difficulty: QuestionDifficulty) {
    switch (difficulty) {
      case 'Easy':
        return 'brightgreen';
      case 'Medium':
        return 'orange';
      case 'Hard':
        return 'red';
    }
  }
  createDifficultyBadge(difficulty: QuestionDifficulty) {
    return `<img src='https://img.shields.io/badge/Difficulty-${difficulty}-${this.getDifficultyColor(
      difficulty,
    )}' alt='Difficulty: ${difficulty}' />`;
  }
  async createReadmeFile(
    path: string,
    content: string,
    message: string,
    problemSlug: string,
    questionTitle: string,
    difficulty: QuestionDifficulty,
  ): Promise<boolean> {
    //check if that file already exists
    //if it does, Update the file with the new content
    //if it doesn't, create a new file with the content
    const mdContent = `<h2><a href="https://leetcode.com/problems/${problemSlug}">${questionTitle}</a></h2> ${this.createDifficultyBadge(
      difficulty,
    )}<hr>${content}`;

    return this.upload(path, 'README.md', mdContent, message);
  }
  async createNotesFile(
    path: string,
    notes: string,
    message: string,
    questionTitle: string,
  ): Promise<boolean> {
    //check if that file already exists
    //if it does, Update the file with the new content
    //if it doesn't, create a new file with the content
    const mdContent = `<h2>${questionTitle} Notes</h2><hr>${notes}`;

    return this.upload(path, 'Notes.md', mdContent, message);
  }
  async createSolutionFile(
    path: string,
    code: string,
    problemName: string, //the code
    lang: string, //.py, .cpp, .java etc
    stats: {
      memory: number;
      memoryDisplay: string;
      memoryPercentile: number;
      runtime: number;
      runtimeDisplay: string;
      runtimePercentile: number;
    },
  ): Promise<boolean> {
    //check if that file already exists
    //if it does, Update the file with the new content
    //if it doesn't, create a new file with the content
    const msg = `Time: ${stats.runtimeDisplay} (${stats.runtimePercentile.toFixed(2)}%) | Memory: ${
      stats.memoryDisplay
    } (${stats.memoryPercentile.toFixed(2)}%) - LeetSync`;
    return this.upload(path, `${problemName}${lang}`, code, msg);
  }

  async submit(
    submission: Submission, //todo: define the submission type
  ): Promise<boolean> {
    const hasCredentials = await this.ensureCredentials();
    if (!hasCredentials) return false;
    const {
      code,
      memory,
      memoryDisplay,
      memoryPercentile,
      runtime,
      runtimePercentile,
      runtimeDisplay,
      lang,
      statusCode,
      question,
      notes,
    } = submission;

    if (statusCode !== 10) {
      //failed submission
      console.log('❌ Failed Attempt');
      return false;
    }
    //create a path for the files to be uploaded
    const frontendId =
      (question as any).frontendQuestionId ?? question.questionFrontendId ?? question.questionId ?? 'unknown';
    let basePath = `${frontendId}-${question.titleSlug}`;

    if (this.github_leetsync_subdirectory) {
      basePath = `${this.github_leetsync_subdirectory}/${basePath}`;
    }

    const { title, titleSlug, content, difficulty, questionId } = question;

    const langExtension = this.getProblemExtension(lang.verboseName);

    if (!langExtension) {
      console.log('❌ Language not supported');
      return false;
    }
    const readmeUploaded = await this.createReadmeFile(
      basePath,
      content,
      `Added README.md file for ${title}`,
      titleSlug,
      title,
      difficulty,
    );
    if (!readmeUploaded) return false;

    if (notes && notes?.length) {
      const notesUploaded = await this.createNotesFile(
        basePath,
        notes,
        `Added Notes.md file for ${title}`,
        titleSlug,
      );
      if (!notesUploaded) return false;
    }

    const solutionUploaded = await this.createSolutionFile(
      basePath,
      code,
      question.titleSlug,
      langExtension,
      {
        memory,
        memoryDisplay,
        memoryPercentile,
        runtime,
        runtimeDisplay,
        runtimePercentile,
      },
    );
    if (!solutionUploaded) return false;

    const todayTimestamp = Date.now();

    chrome.storage.sync.set({
      lastSolved: { slug: titleSlug, timestamp: todayTimestamp },
    });

    //update the problems solved
    const { problemsSolved } = (await chrome.storage.sync.get('problemsSolved')) ?? {
      problemsSolved: [],
    }; //{slug: {...info}}

    chrome.storage.sync.set({
      problemsSolved: {
        ...problemsSolved,
        [titleSlug]: {
          question: {
            difficulty,
            questionId,
          },
          timestamp: todayTimestamp,
        },
      },
    });
    //create a new solution file with the code inside the folder
    return true;
  }
}
