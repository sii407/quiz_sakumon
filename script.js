document.addEventListener('DOMContentLoaded', () => {
    // モード切替関連
    const btnView = document.getElementById('btn-view');
    const btnSolve = document.getElementById('btn-solve');
    const quizPlayerArea = document.getElementById('quiz-player-area');
    const quizSwitcher = document.getElementById('quiz-switcher');
    const viewDownloadArea = document.getElementById('view-download-area');
    const tabButtons = document.querySelectorAll('.quiz-tab-btn');

    // プレイヤーUI要素
    const currentNumEl = document.getElementById('current-num');
    const totalNumEl = document.getElementById('total-num');
    const correctCountEl = document.getElementById('correct-count');
    const accuracyRateEl = document.getElementById('accuracy-rate');
    const toggleTts = document.getElementById('toggle-tts');
    const toggleShuffle = document.getElementById('toggle-shuffle');
    const btnReset = document.getElementById('btn-reset');

    const playerCard = document.querySelector('.player-card:not(.result-card)');
    const resultCard = document.getElementById('result-card');
    const questionIdBadge = document.getElementById('question-id-badge');
    const btnReplayTts = document.getElementById('btn-replay-tts');
    const typewriterQuestionEl = document.getElementById('typewriter-question');

    const phaseReading = document.getElementById('phase-reading');
    const phaseAnswering = document.getElementById('phase-answering');
    const btnBuzz = document.getElementById('btn-buzz');
    const playerAnswerText = document.getElementById('player-answer-text');
    const btnCorrect = document.getElementById('btn-correct');
    const btnIncorrect = document.getElementById('btn-incorrect');
    const btnRestart = document.getElementById('btn-restart');

    // 状態管理変数
    let currentMode = 'solve';
    let rawQuizData = [];
    let activeQuestions = [];
    let currentIndex = 0;
    let answeredCount = 0;
    let correctCount = 0;
    let typingTimer = null;
    const CHAR_INTERVAL_MS = 75; // 1文字あたりの表示速度(ミリ秒)

    // --- 音声読み上げ機能 (Web Speech API) ---
    function speakText(text) {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel(); // 前の音声を停止

        if (!toggleTts.checked || currentMode !== 'solve') return;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ja-JP';
        utterance.rate = 1.15; // クイズ読み上げ向けに少しテンポアップ
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
    }

    function stopSpeech() {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
    }

    // --- データ読み込み ---
    async function loadQuizData(fileName) {
        try {
            const response = await fetch(fileName);
            if (!response.ok) throw new Error('データの読み込みに失敗しました');
            const data = await response.json();

            // 問題文が空のデータ(85〜100など)を除外
            rawQuizData = data.filter(item => item.question && item.question.trim() !== '');
            startNewSession();
        } catch (error) {
            console.error(error);
            typewriterQuestionEl.textContent = 'クイズデータの読み込み中にエラーが発生しました。';
        }
    }

    // --- セッション開始・リセット ---
    function startNewSession() {
        stopTyping();
        stopSpeech();

        activeQuestions = [...rawQuizData];
        if (toggleShuffle.checked) {
            for (let i = activeQuestions.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [activeQuestions[i], activeQuestions[j]] = [activeQuestions[j], activeQuestions[i]];
            }
        }

        currentIndex = 0;
        answeredCount = 0;
        correctCount = 0;
        updateStatsUI();

        resultCard.style.display = 'none';
        playerCard.style.display = 'flex';
        showQuestion(currentIndex);
    }

    // --- 問題表示（1文字ずつタイプライター演出） ---
    function showQuestion(index) {
        stopTyping();
        stopSpeech();

        if (index >= activeQuestions.length) {
            showFinalResult();
            return;
        }

        const item = activeQuestions[index];
        currentNumEl.textContent = index + 1;
        totalNumEl.textContent = activeQuestions.length;
        questionIdBadge.textContent = `Q${item.id}`;

        // フェーズを「出題中」にリセット
        phaseReading.style.display = 'block';
        phaseAnswering.style.display = 'none';
        typewriterQuestionEl.textContent = '';
        typewriterQuestionEl.classList.add('typing');

        // 音声読み上げ開始
        speakText(item.question);

        // 1文字ずつ表示
        const chars = Array.from(item.question);
        let charIdx = 0;

        typingTimer = setInterval(() => {
            if (charIdx < chars.length) {
                typewriterQuestionEl.textContent += chars[charIdx];
                charIdx++;
            } else {
                stopTyping();
            }
        }, CHAR_INTERVAL_MS);
    }

    function stopTyping() {
        if (typingTimer) {
            clearInterval(typingTimer);
            typingTimer = null;
        }
        typewriterQuestionEl.classList.remove('typing');
    }

    // --- 「わかった！（答えを見る）」押下時 ---
    btnBuzz.addEventListener('click', () => {
        const item = activeQuestions[currentIndex];
        stopTyping();
        stopSpeech();

        // 途中で止めた場合も、答え合わせ時に問題文の全文を表示する
        typewriterQuestionEl.textContent = item.question;
        playerAnswerText.textContent = item.answer;

        phaseReading.style.display = 'none';
        phaseAnswering.style.display = 'block';
    });

    // --- 正解・不正解の判定 ---
    function handleJudge(isCorrect) {
        answeredCount++;
        if (isCorrect) {
            correctCount++;
        }
        updateStatsUI();

        currentIndex++;
        showQuestion(currentIndex);
    }

    btnCorrect.addEventListener('click', () => handleJudge(true));
    btnIncorrect.addEventListener('click', () => handleJudge(false));

    // --- ステータス・正答率の更新 ---
    function updateStatsUI() {
        correctCountEl.textContent = correctCount;
        const rate = answeredCount === 0 ? 0 : (correctCount / answeredCount) * 100;
        accuracyRateEl.textContent = `${rate.toFixed(1)}%`;
    }

    // --- 全問終了画面 ---
    function showFinalResult() {
        stopTyping();
        stopSpeech();
        playerCard.style.display = 'none';
        resultCard.style.display = 'flex';

        const rate = answeredCount === 0 ? 0 : (correctCount / answeredCount) * 100;
        document.getElementById('final-correct').textContent = correctCount;
        document.getElementById('final-total').textContent = answeredCount;
        document.getElementById('final-accuracy').textContent = `${rate.toFixed(1)}%`;
    }

    // --- イベントリスナー ---
    btnReplayTts.addEventListener('click', () => {
        if (activeQuestions[currentIndex]) {
            speakText(activeQuestions[currentIndex].question);
        }
    });

    toggleTts.addEventListener('change', () => {
        if (!toggleTts.checked) {
            stopSpeech();
        } else if (phaseReading.style.display !== 'none' && activeQuestions[currentIndex]) {
            speakText(activeQuestions[currentIndex].question);
        }
    });

    toggleShuffle.addEventListener('change', startNewSession);
    btnReset.addEventListener('click', startNewSession);
    btnRestart.addEventListener('click', startNewSession);

    // タブ切り替え
    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            tabButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            loadQuizData(button.getAttribute('data-file'));
        });
    });

    // モード切り替え（解く / 見る）
    btnView.addEventListener('click', () => {
        currentMode = 'view';
        stopTyping();
        stopSpeech();

        btnView.classList.add('active');
        btnSolve.classList.remove('active');
        quizPlayerArea.style.display = 'none';
        quizSwitcher.style.display = 'none';
        viewDownloadArea.style.setProperty('display', 'flex', 'important');
    });

    btnSolve.addEventListener('click', () => {
        currentMode = 'solve';
        btnSolve.classList.add('active');
        btnView.classList.remove('active');

        quizSwitcher.style.display = 'flex';
        viewDownloadArea.style.setProperty('display', 'none', 'important');
        quizPlayerArea.style.display = 'flex';
    });

    // 初期化
    loadQuizData('quiz-data.json');
});