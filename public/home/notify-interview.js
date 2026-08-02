import {
  acceptInterviewConsent,
  completeInterview,
  saveInterviewAnswer,
  saveProfileAnswer
} from './notify-interview-api.js';
import {
  hasInterviewConsent,
  initializeInterviewSession,
  markInterviewConsent,
  recordInterviewEvent,
  sessionId
} from './notify-interview-analytics.js';

const DRAFT_KEY = 'doripe_interview_draft';
let interviewSessionId = sessionId();

const screens = [...document.querySelectorAll('[data-screen]')];
const globalStatus = document.querySelector('#global-status');
const questionProgress = document.querySelector('[data-question-progress]');
const questionProgressText = document.querySelector('#question-progress-text');
const consentCheckbox = document.querySelector('#interview-consent');
const ageConfirmationCheckbox = document.querySelector('#age-confirmation-14-plus');
const consentSubmit = document.querySelector('#consent-submit');
const consentStatus = document.querySelector('#consent-status');
const profileThread = document.querySelector('[data-profile-thread]');
const profileQuestionRow = profileThread.querySelector('.message-row--doripe');
const profilePrompt = document.querySelector('#profile-prompt');
const profileOptions = document.querySelector('[data-profile-options]');
const profileReplyPanel = profileOptions.closest('.reply-panel');
const profileStatus = document.querySelector('#profile-status');
const chatThread = document.querySelector('[data-chat-thread]');
const answerForm = document.querySelector('#answer-form');
const answerInput = document.querySelector('#answer-input');
const answerSend = document.querySelector('#answer-send');
const answerStatus = document.querySelector('#answer-status');
const contactThread = document.querySelector('[data-contact-thread]');
const contactQuestionRow = contactThread.querySelector('.message-row--doripe');
const contactForm = document.querySelector('#contact-form');
const phoneInput = document.querySelector('#phone-input');
const launchConsent = document.querySelector('#launch-consent');
const followupConsent = document.querySelector('#followup-consent');
const contactSubmit = document.querySelector('#contact-submit');
const contactStatus = document.querySelector('#contact-status');
const completeThread = document.querySelector('[data-complete-thread]');
const completeMessageRow = completeThread.querySelector('.message-row--complete');
const completeHomeLink = completeThread.querySelector('.primary-button--link');

let progress = null;
let currentQuestionKey = null;
let currentShownAt = null;
let pendingAnswer = null;
let pendingCompletion = null;
let profileBusy = false;
const recordedViewKeys = new Set();

function recordViewEvent(name, stepKey, elementKey) {
  const viewKey = `${name}:${stepKey}:${elementKey}`;
  if (recordedViewKeys.has(viewKey)) return;
  recordedViewKeys.add(viewKey);
  recordInterviewEvent(name, stepKey, elementKey);
}

function showScreen(kind) {
  for (const screen of screens) screen.hidden = screen.dataset.screen !== kind;
  questionProgress.hidden = kind !== 'question';
}

function showFatalError(message) {
  globalStatus.textContent = message;
  globalStatus.hidden = false;
}

function clearFatalError() {
  globalStatus.textContent = '';
  globalStatus.hidden = true;
}

function setLoading(button, loading) {
  button.classList.toggle('is-loading', loading);
  if (loading) {
    button.setAttribute('aria-busy', 'true');
  } else {
    button.removeAttribute('aria-busy');
  }
}

function createBubble(type, text, examples = []) {
  const row = document.createElement('div');
  row.className = `message-row message-row--${type}`;

  if (type === 'doripe') {
    const avatar = document.createElement('img');
    avatar.className = 'message-avatar';
    avatar.src = '/favicon.svg';
    avatar.alt = '';
    row.append(avatar);
  }

  const bubble = document.createElement('article');
  bubble.className = `message message--${type}`;

  const copy = document.createElement('p');
  copy.textContent = text;
  bubble.append(copy);

  if (type === 'doripe' && Array.isArray(examples) && examples.length > 0) {
    const exampleText = document.createElement('small');
    exampleText.className = 'message-examples';
    exampleText.textContent = `답변 예시 · ${examples.join(' / ')}`;
    bubble.append(exampleText);
  }
  row.append(bubble);
  return row;
}

function createTypingBubble(isTransition = false) {
  const row = document.createElement('div');
  row.className = 'message-row message-row--doripe';
  if (isTransition) row.dataset.transitionTyping = '';

  const avatar = document.createElement('img');
  avatar.className = 'message-avatar';
  avatar.src = '/favicon.svg';
  avatar.alt = '';

  const bubble = document.createElement('article');
  bubble.className = 'message message--doripe message--typing';
  bubble.innerHTML = '<div class="typing-indicator" aria-hidden="true"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div><span class="sr-only">Doripe가 답변을 작성하고 있습니다.</span>';
  row.append(avatar, bubble);
  return row;
}

function showTransitionReply(screenKind, userText) {
  const thread = document.querySelector(`[data-screen="${screenKind}"] .chat-thread`);
  if (!thread) return [];
  const elements = [];
  if (userText) {
    const userBubble = createBubble('user', userText);
    thread.append(userBubble);
    elements.push(userBubble);
  }
  const typingBubble = createTypingBubble(true);
  thread.append(typingBubble);
  elements.push(typingBubble);
  requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  return elements;
}

function removeTransitionReply(elements) {
  for (const element of elements) element.remove();
}

function readDraft(questionKey) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    return draft?.questionKey === questionKey && typeof draft.answer === 'string' ? draft.answer : '';
  } catch {
    return '';
  }
}

function findQuestion(key) {
  return progress?.questions?.find((question) => question.key === key);
}

function asHistory(row) {
  row.classList.add('message-row--history');
  return row;
}

function profileAnswerLabel(step, value) {
  return step.options?.find((option) => option[0] === value)?.[1] || value;
}

function appendConversationHistory(thread) {
  thread.replaceChildren();
  thread.append(asHistory(createBubble(
    'doripe',
    '안녕하세요! Doripe입니다 👋\n당신의 외출 경험을 솔직하게 들려주세요.\n편하게 답해 주시면 됩니다 🙂'
  )));

  if (progress?.session?.consentedAt && progress?.session?.ageConfirmed14Plus) {
    thread.append(asHistory(createBubble('user', '개인정보 수집·이용에 동의했습니다 🙂')));
  }

  for (const step of progress?.profileSteps || []) {
    const value = progress?.profile?.[step.key];
    if (!value) continue;
    thread.append(asHistory(createBubble('doripe', step.prompt)));
    thread.append(asHistory(createBubble('user', profileAnswerLabel(step, value))));
  }

  for (const savedAnswer of progress?.answers || []) {
    const savedQuestion = findQuestion(savedAnswer.questionKey);
    if (!savedQuestion) continue;
    thread.append(asHistory(createBubble('doripe', savedQuestion.prompt, savedQuestion.examples)));
    thread.append(asHistory(createBubble('user', savedAnswer.answer)));
  }
}

function scrollConversationToEnd(thread) {
  requestAnimationFrame(() => {
    thread.style.scrollBehavior = 'auto';
    thread.scrollTop = thread.scrollHeight;
    requestAnimationFrame(() => { thread.style.scrollBehavior = ''; });
  });
}

function renderConsent() {
  showScreen('consent');
  consentStatus.textContent = '';
  updateConsentSubmit();
}

function updateConsentSubmit() {
  consentSubmit.disabled = !consentCheckbox.checked || !ageConfirmationCheckbox.checked;
}

function renderProfile(nextStep) {
  const step = progress.profileSteps?.find((item) => item.key === nextStep.key);
  if (!step) {
    showFatalError('기본정보 문항을 불러오지 못했어요. 잠시 후 다시 시도해주세요.');
    return;
  }

  showScreen('profile');
  recordViewEvent('profile_view', 'profile', 'profile_screen');
  appendConversationHistory(profileThread);
  profilePrompt.textContent = step.prompt;
  profileThread.append(profileQuestionRow, profileReplyPanel);
  profileStatus.textContent = '';
  profileOptions.replaceChildren();

  for (const option of step.options) {
    const button = document.createElement('button');
    button.className = 'profile-option';
    button.type = 'button';
    button.textContent = option[1];
    button.addEventListener('click', () => saveProfile(step.key, option[0], button));
    profileOptions.append(button);
  }
  scrollConversationToEnd(profileThread);
}

function renderQuestion(nextStep) {
  const question = findQuestion(nextStep.key);
  if (!question) {
    showFatalError('현재 질문을 불러오지 못했어요. 잠시 후 다시 시도해주세요.');
    return;
  }

  showScreen('question');
  recordViewEvent('question_view', question.key, 'question');
  questionProgressText.textContent = `${nextStep.index + 1} / 13`;
  appendConversationHistory(chatThread);
  chatThread.append(createBubble('doripe', question.prompt, question.examples));

  if (currentQuestionKey !== question.key) {
    currentQuestionKey = question.key;
    currentShownAt = new Date().toISOString();
    pendingAnswer = null;
  }
  answerInput.value = readDraft(question.key);
  answerInput.disabled = false;
  answerStatus.textContent = '';
  answerStatus.setAttribute('role', 'status');
  answerSend.disabled = false;
  setLoading(answerSend, false);

  scrollConversationToEnd(chatThread);
}

function renderContact() {
  showScreen('contact');
  recordViewEvent('contact_view', 'contact', 'contact_screen');
  appendConversationHistory(contactThread);
  contactThread.append(contactQuestionRow, contactForm);
  contactStatus.textContent = '';
  updateContactSubmit();
  scrollConversationToEnd(contactThread);
}

function renderComplete() {
  sessionStorage.removeItem(DRAFT_KEY);
  currentQuestionKey = null;
  pendingAnswer = null;
  pendingCompletion = null;
  showScreen('complete');
  appendConversationHistory(completeThread);
  completeThread.append(
    createBubble('user', '출시 알림을 신청했습니다 🎁'),
    completeMessageRow,
    completeHomeLink
  );
  scrollConversationToEnd(completeThread);
}

function render(nextProgress) {
  progress = nextProgress;
  clearFatalError();

  switch (progress?.nextStep?.kind) {
    case 'consent':
      renderConsent();
      break;
    case 'profile':
      renderProfile(progress.nextStep);
      break;
    case 'question':
      renderQuestion(progress.nextStep);
      break;
    case 'contact':
      renderContact();
      break;
    case 'complete':
      renderComplete();
      break;
    default:
      showFatalError('진행 상태를 확인하지 못했어요. 잠시 후 다시 시도해주세요.');
  }
}

consentCheckbox.addEventListener('change', updateConsentSubmit);
ageConfirmationCheckbox.addEventListener('change', updateConsentSubmit);

consentSubmit.addEventListener('click', async () => {
  if (!consentCheckbox.checked || !ageConfirmationCheckbox.checked || consentSubmit.disabled) return;
  consentSubmit.disabled = true;
  setLoading(consentSubmit, true);
  consentStatus.textContent = '';
  const transitionReply = showTransitionReply('consent', '동의하고 시작하겠습니다 🙂');
  try {
    const initialized = await initializeInterviewSession({ create: true });
    if (!initialized) throw new Error('신청 화면을 준비하지 못했어요.');
    interviewSessionId = sessionId();
    if (!interviewSessionId) throw new Error('신청 화면을 준비하지 못했어요.');
    const nextProgress = await acceptInterviewConsent({
      sessionId: interviewSessionId,
      consent: true,
      ageConfirmed14Plus: true
    });
    markInterviewConsent(interviewSessionId);
    recordViewEvent('consent_view', 'consent', 'consent_screen');
    recordInterviewEvent('consent_accept', 'consent', 'consent_accept');
    render(nextProgress);
  } catch (error) {
    consentStatus.textContent = error.message;
  } finally {
    removeTransitionReply(transitionReply);
    setLoading(consentSubmit, false);
    updateConsentSubmit();
  }
});

async function saveProfile(key, value, selectedButton) {
  if (profileBusy) return;
  profileBusy = true;
  const buttons = [...profileOptions.querySelectorAll('button')];
  for (const button of buttons) button.disabled = true;
  selectedButton.classList.add('is-saving');
  setLoading(selectedButton, true);
  profileStatus.textContent = '';
  const transitionReply = showTransitionReply('profile', selectedButton.textContent);
  try {
    const nextProgress = await saveProfileAnswer({ sessionId: interviewSessionId, key, value });
    recordInterviewEvent('profile_select', key, 'profile_option');
    render(nextProgress);
  } catch (error) {
    profileStatus.textContent = error.message;
    for (const button of buttons) button.disabled = false;
  } finally {
    removeTransitionReply(transitionReply);
    setLoading(selectedButton, false);
    selectedButton.classList.remove('is-saving');
    profileBusy = false;
  }
}

answerInput.addEventListener('input', () => {
  if (!currentQuestionKey) return;
  const answer = answerInput.value;
  if (answer) {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ questionKey: currentQuestionKey, answer }));
  } else {
    sessionStorage.removeItem(DRAFT_KEY);
  }
  if (pendingAnswer && pendingAnswer.answer !== answer.trim()) pendingAnswer = null;
  answerStatus.textContent = '';
  answerStatus.setAttribute('role', 'status');
});

answerInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!answerSend.disabled) answerForm.requestSubmit();
});

answerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const answer = answerInput.value.trim();
  if (answer.length < 2) {
    answerStatus.textContent = '답변을 2자 이상 적어주세요.';
    answerStatus.setAttribute('role', 'alert');
    answerInput.focus();
    return;
  }

  if (!pendingAnswer || pendingAnswer.questionKey !== currentQuestionKey || pendingAnswer.answer !== answer) {
    pendingAnswer = {
      sessionId: interviewSessionId,
      submissionId: crypto.randomUUID(),
      questionKey: currentQuestionKey,
      answer,
      shownAt: currentShownAt || new Date().toISOString(),
      answeredAt: new Date().toISOString()
    };
  }

  answerInput.disabled = true;
  answerSend.disabled = true;
  setLoading(answerSend, true);
  answerStatus.textContent = '';
  answerStatus.setAttribute('role', 'status');
  const transitionReply = showTransitionReply('question', answer);
  try {
    const nextProgress = await saveInterviewAnswer(pendingAnswer);
    recordInterviewEvent('answer_submit', pendingAnswer.questionKey, 'answer_send');
    sessionStorage.removeItem(DRAFT_KEY);
    pendingAnswer = null;
    answerInput.value = '';
    render(nextProgress);
  } catch (error) {
    answerStatus.textContent = `${error.message} 입력한 답변은 그대로 두었어요. 다시 보내주세요.`;
    answerStatus.setAttribute('role', 'alert');
  } finally {
    removeTransitionReply(transitionReply);
    answerInput.disabled = false;
    answerSend.disabled = false;
    setLoading(answerSend, false);
  }
});

function normalizedPhone() {
  return phoneInput.value.replace(/\D/g, '');
}

function updateContactSubmit() {
  contactSubmit.disabled = !/^010\d{8}$/.test(normalizedPhone()) || !launchConsent.checked;
}

for (const control of [phoneInput, launchConsent, followupConsent]) {
  control.addEventListener('input', () => {
    const nextPhone = normalizedPhone();
    if (pendingCompletion && (pendingCompletion.phone !== nextPhone || pendingCompletion.followupConsent !== followupConsent.checked)) {
      pendingCompletion = null;
    }
    contactStatus.textContent = '';
    contactStatus.setAttribute('role', 'status');
    updateContactSubmit();
  });
  control.addEventListener('change', updateContactSubmit);
}

contactForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const phone = normalizedPhone();
  if (!/^010\d{8}$/.test(phone)) {
    contactStatus.textContent = '010으로 시작하는 휴대폰 번호 11자리를 입력해주세요.';
    contactStatus.setAttribute('role', 'alert');
    phoneInput.focus();
    return;
  }
  if (!launchConsent.checked) {
    contactStatus.textContent = '필수 연락 동의를 확인해주세요.';
    contactStatus.setAttribute('role', 'alert');
    launchConsent.focus();
    return;
  }

  if (!pendingCompletion || pendingCompletion.phone !== phone || pendingCompletion.followupConsent !== followupConsent.checked) {
    pendingCompletion = {
      sessionId: interviewSessionId,
      idempotencyKey: crypto.randomUUID(),
      phone,
      launchConsent: true,
      followupConsent: followupConsent.checked
    };
  }

  contactSubmit.disabled = true;
  setLoading(contactSubmit, true);
  contactStatus.textContent = '';
  contactStatus.setAttribute('role', 'status');
  const transitionReply = showTransitionReply('contact', '출시 알림을 신청하겠습니다 🎁');
  try {
    const nextProgress = await completeInterview(pendingCompletion);
    recordInterviewEvent('contact_submit', 'contact', 'contact_submit');
    recordInterviewEvent('interview_complete', 'complete', 'complete_screen');
    render(nextProgress);
  } catch (error) {
    contactStatus.textContent = `${error.message} 입력한 내용은 그대로 두었어요. 다시 시도해주세요.`;
    contactStatus.setAttribute('role', 'alert');
  } finally {
    removeTransitionReply(transitionReply);
    setLoading(contactSubmit, false);
    updateContactSubmit();
  }
});

if (hasInterviewConsent()) {
  initializeInterviewSession()
    .then((nextProgress) => {
      if (!nextProgress) throw new Error('신청 화면을 준비하지 못했어요.');
      if (nextProgress.nextStep?.kind !== 'consent' && nextProgress.nextStep?.kind !== 'complete') {
        const stepKey = nextProgress.nextStep?.kind === 'profile'
          ? nextProgress.nextStep.key
          : nextProgress.nextStep?.kind === 'question'
            ? nextProgress.nextStep.key
            : nextProgress.nextStep?.kind;
        recordInterviewEvent('resume', stepKey, 'resume');
      }
      render(nextProgress);
    })
    .catch((error) => showFatalError(`${error.message} 페이지를 새로고침해 다시 시도해주세요.`));
} else {
  renderConsent();
}
