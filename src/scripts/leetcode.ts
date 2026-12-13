//this script should only run in leetcode/problems/* pages (i.e. the problem page)

import { LeetCodeHandler, GithubHandler } from '../handlers';

const leetcode = new LeetCodeHandler();
const github = new GithubHandler();

const sleep = async (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRecentSubmission = (timestampSeconds: number): boolean => {
  const ageSeconds = Date.now() / 1000 - timestampSeconds;
  return ageSeconds <= 120;
};

chrome.runtime.onMessage.addListener(function (request, _s, sendResponse) {
  if (request && request.type === 'get-submission') {
    const questionSlug = request?.data?.questionSlug;
    sendResponse({ status: 'received', questionSlug });

    if (!questionSlug) return;

    (async () => {
      let submission = await leetcode.getSubmission(questionSlug);
      let retries = 0;

      // Retry if LeetCode is still judging or only an older accepted submission is returned so far
      while ((!submission || !isRecentSubmission(submission.timestamp)) && retries < 5) {
        retries++;
        await sleep(retries * 1000);
        submission = await leetcode.getSubmission(questionSlug);
      }

      if (!submission) {
        console.log('[LeetSync] No accepted submission found for', questionSlug);
        return;
      }

      if (!isRecentSubmission(submission.timestamp)) {
        console.log('[LeetSync] Latest accepted submission is older than 2 minutes, skipping.');
        return;
      }

      const isPushed = await github.submit(submission);
      if (isPushed) {
        console.log('[LeetSync] Synced submission to GitHub:', questionSlug);
        chrome.runtime.sendMessage({ type: 'set-fire-icon' });
      } else {
        console.log('[LeetSync] Failed to push submission to GitHub:', questionSlug);
      }
    })();
  }
});
