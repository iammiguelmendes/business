import './styles.css';
import { BREEDS, type Breed } from './breeds';

// ─── Types ────────────────────────────────────────────────────────────────────

type GamePhase = 'loading' | 'playing' | 'answered' | 'results';

interface HistoryItem {
  breed: Breed;
  correct: boolean;
  imageUrl: string;
}

interface GameState {
  phase: GamePhase;
  questionIndex: number;
  score: number;
  streak: number;
  bestStreak: number;
  currentBreed: Breed | null;
  imageUrl: string | null;
  choices: Breed[];
  selectedAnswer: string | null;
  correctCount: number;
  history: HistoryItem[];
}

// ─── State ────────────────────────────────────────────────────────────────────

const TOTAL_QUESTIONS = 10;

function freshState(): GameState {
  return {
    phase: 'loading',
    questionIndex: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    currentBreed: null,
    imageUrl: null,
    choices: [],
    selectedAnswer: null,
    correctCount: 0,
    history: [],
  };
}

let state = freshState();

// ─── DOM refs ─────────────────────────────────────────────────────────────────

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const screenLanding  = $('screen-landing');
const screenLoading  = $('screen-loading');
const screenGame     = $('screen-game');
const screenResults  = $('screen-results');
const dogImage       = $<HTMLImageElement>('dog-image');
const imageShimmer   = $('image-shimmer');
const scoreDisplay   = $('score-display');
const streakBadge    = $('streak-badge');
const streakCount    = $('streak-count');
const questionNumber = $('q-number');
const qCorrect       = $('q-correct');
const progressDots   = $('progress-dots');
const answerGrid     = $('answer-grid');
const questionText   = $('question-text');
const dogCard        = $('dog-card');
const popupAnchor    = $('score-popup-anchor');

// ─── Question prompts ─────────────────────────────────────────────────────────

const PROMPTS = [
  '🐕 What breed is this dog?',
  '🤔 Can you name this breed?',
  '👀 Which dog breed is this?',
  '🐶 Name that pup!',
  '🎯 Do you know this breed?',
  '🏆 Identify this dog!',
  '🔍 Which breed is this?',
  '🐾 What kind of dog is this?',
  '💭 Can you guess the breed?',
  '⭐ Name this furry friend!',
];

// ─── Utilities ────────────────────────────────────────────────────────────────

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickRandomExcluding<T>(arr: T[], exclude: T): T[] {
  return [...arr].filter(x => x !== exclude).sort(() => Math.random() - 0.5);
}

// ─── API ──────────────────────────────────────────────────────────────────────

async function fetchBreedImage(breed: Breed): Promise<string> {
  const res = await fetch(`https://dog.ceo/api/breed/${breed.path}/images/random`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { status: string; message: string };
  if (data.status !== 'success' || !data.message) throw new Error('bad response');
  return data.message;
}

// ─── Game Logic ───────────────────────────────────────────────────────────────

async function loadQuestion(index: number): Promise<void> {
  state.phase = 'loading';
  state.selectedAnswer = null;
  state.imageUrl = null;
  showLoading();

  for (let attempt = 0; attempt < 6; attempt++) {
    const breed = pickRandom(BREEDS);
    try {
      const imageUrl = await fetchBreedImage(breed);
      const wrongs = pickRandomExcluding(BREEDS, breed).slice(0, 3);
      const choices = [...wrongs, breed].sort(() => Math.random() - 0.5);

      state.phase = 'playing';
      state.questionIndex = index;
      state.currentBreed = breed;
      state.imageUrl = imageUrl;
      state.choices = choices;

      renderGameScreen();
      return;
    } catch {
      // try a different breed
    }
  }

  // All attempts failed — retry after delay
  setTimeout(() => loadQuestion(index), 2000);
}

function submitAnswer(breedValue: string): void {
  if (state.phase !== 'playing' || !state.currentBreed) return;

  const correct = breedValue === state.currentBreed.value;
  const newStreak = correct ? state.streak + 1 : 0;
  const bonus = correct ? Math.max(0, newStreak - 1) * 25 : 0;
  const scoreGain = correct ? 100 + bonus : 0;

  state.phase = 'answered';
  state.selectedAnswer = breedValue;
  state.score += scoreGain;
  state.streak = newStreak;
  state.bestStreak = Math.max(state.bestStreak, newStreak);
  if (correct) state.correctCount++;

  state.history.push({
    breed: state.currentBreed,
    correct,
    imageUrl: state.imageUrl!,
  });

  animateButtons(breedValue, state.currentBreed.value, correct);
  updateScoreUI(scoreGain, correct);
  updateStreakUI();
  updateProgressDots();
  if (correct && qCorrect) qCorrect.textContent = `${state.correctCount} correct`;

  const nextIndex = state.questionIndex + 1;
  setTimeout(() => {
    if (nextIndex >= TOTAL_QUESTIONS) {
      showResults();
    } else {
      loadQuestion(nextIndex);
    }
  }, 1900);
}

// ─── UI: Screens ──────────────────────────────────────────────────────────────

function showLanding(): void {
  state = freshState();
  screenLanding.classList.remove('hidden', 'screen-slide-in');
  void screenLanding.offsetWidth; // force reflow to replay animation
  screenLanding.classList.add('screen-slide-in');
  screenLoading.classList.add('hidden');
  screenGame.classList.add('hidden');
  screenResults.classList.add('hidden');
}

function showLoading(): void {
  screenLanding.classList.add('hidden');
  screenLoading.classList.remove('hidden');
  screenGame.classList.add('hidden');
  screenResults.classList.add('hidden');
}

function renderGameScreen(): void {
  screenLoading.classList.add('hidden');
  screenGame.classList.remove('hidden');
  screenResults.classList.add('hidden');

  // Header
  questionNumber.textContent = String(state.questionIndex + 1);
  qCorrect.textContent = `${state.correctCount} correct`;
  questionText.textContent = PROMPTS[state.questionIndex % PROMPTS.length];

  // Score / streak
  scoreDisplay.textContent = `${state.score} pts`;
  updateStreakUI();

  // Progress
  updateProgressDots();

  // Image — show shimmer while loading
  imageShimmer.style.display = 'block';
  dogImage.classList.remove('img-visible');
  dogImage.src = state.imageUrl!;
  dogImage.onload = () => {
    imageShimmer.style.display = 'none';
    dogImage.classList.add('img-visible');
  };
  dogImage.onerror = () => {
    imageShimmer.style.display = 'none';
    dogImage.classList.add('img-visible');
  };

  // Slide in the card
  dogCard.classList.remove('dog-card-enter');
  void (dogCard as HTMLElement).offsetWidth; // force reflow
  dogCard.classList.add('dog-card-enter');

  // Render answer buttons
  renderAnswerButtons();
}

// ─── UI: Progress ─────────────────────────────────────────────────────────────

function updateProgressDots(): void {
  progressDots.innerHTML = '';
  for (let i = 0; i < TOTAL_QUESTIONS; i++) {
    const dot = document.createElement('div');
    dot.className = 'progress-dot';
    if (i < state.history.length) {
      dot.classList.add(state.history[i].correct ? 'dot-correct' : 'dot-wrong');
    } else if (i === state.questionIndex) {
      dot.classList.add('dot-current');
    } else {
      dot.classList.add('dot-empty');
    }
    progressDots.appendChild(dot);
  }
}

// ─── UI: Score & Streak ───────────────────────────────────────────────────────

function updateScoreUI(gained: number, correct: boolean): void {
  scoreDisplay.textContent = `${state.score} pts`;

  if (correct) {
    scoreDisplay.classList.remove('score-bump');
    void scoreDisplay.offsetWidth;
    scoreDisplay.classList.add('score-bump');

    // Floating popup
    const popup = document.createElement('div');
    popup.className = 'score-popup';
    popup.textContent = state.streak >= 2 ? `+${gained} 🔥` : `+${gained}`;
    popupAnchor.appendChild(popup);
    setTimeout(() => popup.remove(), 1500);
  }
}

function updateStreakUI(): void {
  if (state.streak >= 2) {
    streakBadge.classList.remove('hidden');
    streakBadge.style.display = 'flex';
    streakCount.textContent = `${state.streak} streak`;
    streakBadge.classList.remove('streak-bump');
    void streakBadge.offsetWidth;
    streakBadge.classList.add('streak-bump');
  } else {
    streakBadge.classList.add('hidden');
    streakBadge.style.display = '';
  }
}

// ─── UI: Answer Buttons ───────────────────────────────────────────────────────

const LABELS = ['A', 'B', 'C', 'D'];

function renderAnswerButtons(): void {
  answerGrid.innerHTML = '';

  state.choices.forEach((choice, i) => {
    const btn = document.createElement('button');
    btn.className = 'answer-btn';
    btn.dataset.value = choice.value;
    btn.innerHTML = `
      <span class="answer-label">${LABELS[i]}</span>
      <span class="answer-text">${choice.label}</span>
    `;
    btn.addEventListener('click', () => submitAnswer(choice.value));
    answerGrid.appendChild(btn);

    // Staggered entrance
    setTimeout(() => btn.classList.add('appear'), i * 55);
  });
}

function animateButtons(selected: string, correct: string, isCorrect: boolean): void {
  const buttons = answerGrid.querySelectorAll<HTMLButtonElement>('.answer-btn');

  buttons.forEach(btn => {
    btn.disabled = true;
    const val = btn.dataset.value!;

    if (val === correct) {
      btn.classList.add('state-correct');
      btn.innerHTML += `<span class="answer-icon">✓</span>`;
    } else if (val === selected && !isCorrect) {
      btn.classList.add('state-wrong');
      btn.innerHTML += `<span class="answer-icon">✗</span>`;
    } else {
      btn.classList.add('state-dim');
    }
  });
}

// ─── UI: Results Screen ───────────────────────────────────────────────────────

function showResults(): void {
  state.phase = 'results';
  screenLoading.classList.add('hidden');
  screenGame.classList.add('hidden');
  screenResults.classList.remove('hidden');

  const pct = Math.round((state.correctCount / TOTAL_QUESTIONS) * 100);
  const { grade, emoji } =
    pct === 100 ? { grade: 'Perfect Score!', emoji: '🏆' } :
    pct >= 80   ? { grade: 'Dog Expert!',    emoji: '🎯' } :
    pct >= 60   ? { grade: 'Pretty Good!',   emoji: '👍' } :
    pct >= 40   ? { grade: 'Keep Practicing', emoji: '📚' } :
                  { grade: 'Woof! Try Again', emoji: '🐾' };

  screenResults.innerHTML = `
    <div class="results-container">

      <div class="text-5xl mb-1">${emoji}</div>
      <div class="results-grade">${grade}</div>

      <div class="flex flex-col items-center gap-0">
        <div class="results-score-value">${state.score}</div>
        <div class="results-score-label">total points</div>
      </div>

      <div class="results-stats">
        <div class="stat-card">
          <div class="stat-value">${state.correctCount}/${TOTAL_QUESTIONS}</div>
          <div class="stat-label">Correct</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${pct}%</div>
          <div class="stat-label">Accuracy</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${state.bestStreak}🔥</div>
          <div class="stat-label">Best Streak</div>
        </div>
      </div>

      <div class="history-section w-full">
        <p class="history-title">Your answers</p>
        <div class="history-grid">
          ${state.history.map(item => `
            <div>
              <div class="history-thumb ${item.correct ? 'h-correct' : 'h-wrong'}">
                <img src="${item.imageUrl}" alt="${item.breed.label}" loading="lazy" />
                <div class="history-overlay">${item.correct ? '✓' : '✗'}</div>
              </div>
              <p class="history-breed-name ${item.correct ? 'h-correct' : 'h-wrong'}">${item.breed.label}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="flex flex-col gap-2.5 w-full">
        <button id="play-again-btn" class="play-again-btn">
          Play Again 🐾
        </button>
        <div class="flex gap-2">
          <button id="share-btn" class="share-btn flex-1">
            📋 Share Results
          </button>
          <button id="home-results-btn" class="home-results-btn flex-1">
            ← Home
          </button>
        </div>
      </div>

    </div>
  `;

  const finalScore = state.score;
  const finalCorrect = state.correctCount;
  const finalStreak = state.bestStreak;
  const finalPct = pct;

  document.getElementById('play-again-btn')!.addEventListener('click', () => {
    state = freshState();
    loadQuestion(0);
  });

  document.getElementById('home-results-btn')!.addEventListener('click', () => showLanding());

  document.getElementById('share-btn')!.addEventListener('click', () => {
    const streakLine = finalStreak >= 2 ? `🔥 Best streak: ${finalStreak}x\n` : '';
    const text =
      `🐾 DogQuiz — Breed Challenge\n\n` +
      `I scored ${finalScore} pts!\n` +
      `✅ ${finalCorrect}/${TOTAL_QUESTIONS} correct (${finalPct}%)\n` +
      `${streakLine}\n` +
      `Can you beat me? 👇\n${window.location.href}`;

    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('share-btn');
      if (!btn) return;
      btn.textContent = '✓ Copied!';
      btn.classList.add('share-btn-copied');
      setTimeout(() => {
        btn.textContent = '📋 Share Results';
        btn.classList.remove('share-btn-copied');
      }, 2000);
    });
  });
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

$('cta-btn').addEventListener('click', () => loadQuestion(0));
$('cta-btn-2').addEventListener('click', () => loadQuestion(0));
$('home-btn').addEventListener('click', () => showLanding());
