import { executeChallengeRequest, ChallengeWorkerRequest } from '../engine/challengeRunner';

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<ChallengeWorkerRequest>) => void) | null;
  postMessage: (value: unknown) => void;
};

workerScope.onmessage = (event) => {
  try {
    workerScope.postMessage(executeChallengeRequest(event.data));
  } catch (error) {
    workerScope.postMessage({
      challengeId: event.data?.challengeId ?? 'unknown',
      status: 'error',
      passed: false,
      passedAssertions: 0,
      totalAssertions: 0,
      cases: [],
      elapsedMs: 0,
      executionError: error instanceof Error ? error.message : String(error),
      diagnostics: [],
    });
  }
};
