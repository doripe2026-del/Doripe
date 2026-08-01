async function request(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data?.error?.message || '저장하지 못했어요.'), {
      code: data?.error?.code
    });
  }
  return data;
}

export const startInterview = (input) => request('/api/interview/start', input);
export const acceptInterviewConsent = (input) => request('/api/interview/consent', input);
export const saveProfileAnswer = (input) => request('/api/interview/profile', input);
export const saveInterviewAnswer = (input) => request('/api/interview/answer', input);
export const completeInterview = (input) => request('/api/interview/complete', input);
