chrome.runtime.onMessage.addListener(function (request, _sender, sendResponse) {
  if (request.type === 'set-fire-icon') {
    //set icon to fire then back to normal after 5 seconds
    chrome.action.setIcon(
      {
        path: '../../icon-fire-96x96.gif',
      },
      () => {
        setTimeout(() => {
          chrome.action.setIcon({
            path: '../../logo96.png',
          });
        }, 5000);
      },
    );
  }
  sendResponse({ status: 'OK' });
});

function syncLeetCodeSessionCookie() {
  chrome.cookies.get({ name: 'LEETCODE_SESSION', url: 'https://leetcode.com/' }, function (cookie) {
    if (!cookie) return;
    chrome.storage.sync.set({ leetcode_session: cookie.value }, () => {
      console.log('Leetcode Synced Successfully');
    });
  });
}

syncLeetCodeSessionCookie();

chrome.cookies.onChanged.addListener(function (info) {
  const { cookie } = info;
  if (cookie.name === 'LEETCODE_SESSION' && cookie.domain.includes('leetcode.com')) {
    chrome.storage.sync.set({ leetcode_session: cookie?.value || null }, () => {
      console.log('Leetcode Re-Synced Successfully');
    });
  }
});

chrome.storage.sync.onChanged.addListener((changes) => {
  console.log('🚀 ~ storage changes:', JSON.stringify(changes, null, 2));
});

const sendMessageToTab = (tabId: number, type: string, data: any) => {
  const deliver = () => {
    chrome.tabs.sendMessage(tabId, { type, data }, function (response) {
      if (!chrome.runtime.lastError) {
        console.log('✅ Acknowledged', response);
        return;
      }

      const message = chrome.runtime.lastError.message || '';
      console.log('[LeetSync] sendMessage error:', message);

      // If the LeetCode tab was opened before extension install/reload, inject content script and retry once.
      if (message.includes('Receiving end does not exist') && chrome.scripting) {
        chrome.scripting.executeScript(
          {
            target: { tabId },
            files: ['static/scripts/leetcode.js'],
          },
          () => {
            if (chrome.runtime.lastError) {
              console.log('[LeetSync] script injection failed:', chrome.runtime.lastError.message);
              return;
            }
            chrome.tabs.sendMessage(tabId, { type, data }, (retryResp) => {
              if (chrome.runtime.lastError) {
                console.log('[LeetSync] retry error:', chrome.runtime.lastError.message);
              } else {
                console.log('✅ Acknowledged after injection', retryResp);
              }
            });
          },
        );
      }
    });
  };

  deliver();
};

export const sendMessageToContentScript = (type: string, data: any) => {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    if (!tabs.length || !tabs[0].id) return;
    sendMessageToTab(tabs[0].id, type, data);
  });
};

// Listen for submit request
chrome.webRequest.onCompleted.addListener(
  (details: chrome.webRequest.WebResponseCacheDetails) => {
    if (
      details.method === 'POST' &&
      details.url.startsWith('https://leetcode.com/problems/') &&
      details.url.includes('/submit')
    ) {
      const questionSlug = details.url.match(/\/problems\/([^/]+)\/submit/)?.[1] ?? null;
      if (!questionSlug) return;
      console.log('[LeetSync] Detected submit for:', questionSlug, 'tab:', details.tabId);
      setTimeout(() => {
        if (details.tabId >= 0) {
          sendMessageToTab(details.tabId, 'get-submission', { questionSlug });
        } else {
          sendMessageToContentScript('get-submission', { questionSlug });
        }
      }, 5000);
    }
  },
  {
    urls: ['https://leetcode.com/problems/*/submit*'],
  },
);
export {};
