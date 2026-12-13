import { GraphQLClient } from 'graphql-request';
let client: GraphQLClient;

export const LEETCODE_GRAPHQL_API_URL = 'https://leetcode.com/graphql';

export function getLeetCodeCsrfToken(): string {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export function getClient() {
  if (!client) {
    client = new GraphQLClient(LEETCODE_GRAPHQL_API_URL, {
      credentials: 'include',
    });
  }
  return client;
}
