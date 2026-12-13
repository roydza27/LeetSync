import { getClient, getLeetCodeCsrfToken } from '../../lib/client';
import { Submission } from '../../types/Submission';
import { GET_SUBMISSIONS, GET_SUBMISSION_DETAILS } from './submission.query';

function getRequestHeaders(): Record<string, string> {
  const csrf = getLeetCodeCsrfToken();
  return csrf ? { 'x-csrftoken': csrf } : {};
}

export const getSubmission = async (
  submissionId: number | string,
  _leetcode_session?: string,
): Promise<{ submissionDetails: Submission } | null> => {
  try {
    const client = getClient();
    const numericId = Number(submissionId);
    return await client.request(
      GET_SUBMISSION_DETAILS,
      {
        submissionId: Number.isNaN(numericId) ? submissionId : numericId,
      },
      getRequestHeaders(),
    );
  } catch (e) {
    console.log('[LeetSync] getSubmission error:', e);
    return null;
  }
};

export const getAllSubmission = async (
  questionSlug: string,
): Promise<{ submissionDetails: Submission } | null> => {
  try {
    const client = getClient();
    return await client.request(
      GET_SUBMISSIONS,
      {
        questionSlug,
        limit: 20,
        offset: 0,
        lastKey: null,
        status: 10,
      },
      getRequestHeaders(),
    );
  } catch (e) {
    console.log('[LeetSync] getAllSubmission error:', e);
    return null;
  }
};
