document.addEventListener('DOMContentLoaded', () => {
    // モード切替関連
    const btnView = document.getElementById('btn-view');
    const btnSolve = document.getElementById('btn-solve');
    const quizPlayerArea = document.getElementById('quiz-player-area');
    const quizSwitcher = document.getElementById('quiz-switcher');
    const viewDownloadArea = document.getElementById('view-download-area');
    const tabButtons = document.querySelectorAll('.quiz-tab-btn');

    // カード・画面エリア
    const startCard = document.getElementById('start-card');
    const playWrapper = document.getElementById('play-wrapper');
    const resultCard = document.getElementById('result-card');

    // スタート設定要素
    const availableCountEl = document.getElementById('available-count');
    const presetButtons = document.querySelectorAll('.preset-btn');
    const customCountInput = document.getElementById('custom-count-input');
    const toggleShuffle = document.getElementById('toggle-shuffle');
    const toggleTts = document.getElementById('toggle-tts');
    const btnStartQuiz = document.getElementById('btn-start-quiz');

    // プレイ画面要素
    const currentNumEl = document.getElementById('current-num');
    const totalNumEl = document.getElementById('total-num');
    const correctCountEl = document.getElementById('correct-count');
    const accuracyRateEl = document.getElementById('accuracy-rate');
    const playToggleTts = document.getElementById('play-toggle-tts');
    const btnBackToSetup = document.getElementById('btn-back-to-setup');

    const questionIdBadge = document.getElementById('question-id-badge');
    const btnReplayTts = document.getElementById('btn-replay-tts');
    const typewriterQuestionEl = document.getElementById('typewriter-question');

    // 3段階フェーズ要素
    const phaseReading = document.getElementById('phase-reading');
    const phaseThinking = document.getElementById('phase-thinking');
    const phaseAnswering = document.getElementById('phase-answering');
    const btnBuzz = document.getElementById('btn-buzz');
    const btnReveal = document.getElementById('btn-reveal');
    const playerAnswerText = document.getElementById('player-answer-text');
    const btnCorrect = document.getElementById('btn-correct');
    const btnIncorrect = document.getElementById('btn-incorrect');

    // 結果画面ボタン
    const btnRetrySame = document.getElementById('btn-retry-same');
    const btnResultToSetup = document.getElementById('btn-result-to-setup');

    // 状態管理変数
    let currentMode = 'solve';
    let rawQuizData = [];
    let activeQuestions = [];
    let currentIndex = 0;
    let answeredCount = 0;
    let correctCount = 0;
    let typingTimer = null;
    const CHAR_INTERVAL_MS = 75;

    // --- 音声読み上げ機能 ---
    function speakText(text) {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();

        if (!playToggleTts.checked || currentMode !== 'solve') return;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ja-JP';
        utterance.rate = 1.15;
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

            // 問題と答えが両方入っている有効データのみ抽出
            rawQuizData = data.filter(item =>
                item.question && item.question.trim() !== '' &&
                item.answer && item.answer.trim() !== ''
            );

            availableCountEl.textContent = rawQuizData.length;
            customCountInput.max = rawQuizData.length;
            if (parseInt(customCountInput.value, 10) > rawQuizData.length) {
                customCountInput.value = rawQuizData.length;
            }

            showSetupScreen();
        } catch (error) {
            console.error(error);
            alert('クイズデータの読み込み中にエラーが発生しました。');
        }
    }

    // --- 画面遷移: 設定画面を表示 ---
    function showSetupScreen() {
        stopTyping();
        stopSpeech();
        startCard.style.display = 'flex';
        playWrapper.style.display = 'none';
        resultCard.style.display = 'none';
    }

    // --- プリセットボタンと数値入力の連動 ---
    presetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            presetButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const val = btn.getAttribute('data-count');
            if (val === 'all') {
                customCountInput.value = rawQuizData.length;
            } else {
                const num = Math.min(parseInt(val, 10), rawQuizData.length);
                customCountInput.value = num;
            }
        });
    });

    customCountInput.addEventListener('input', () => {
        presetButtons.forEach(b => b.classList.remove('active'));
    });

    // スタート画面とプレイ画面の読み上げ設定を同期
    toggleTts.addEventListener('change', () => {
        playToggleTts.checked = toggleTts.checked;
    });
    playToggleTts.addEventListener('change', () => {
        toggleTts.checked = playToggleTts.checked;
        if (!playToggleTts.checked) {
            stopSpeech();
        } else if (phaseReading.style.display !== 'none' && activeQuestions[currentIndex]) {
            speakText(activeQuestions[currentIndex].question);
        }
    });

    // --- クイズ開始処理 ---
    function startQuizSession() {
        if (rawQuizData.length === 0) return;

        stopTyping();
        stopSpeech();

        // 出題数の決定
        let requestedCount = parseInt(customCountInput.value, 10);
        if (isNaN(requestedCount) || requestedCount < 1) requestedCount = 1;
        if (requestedCount > rawQuizData.length) requestedCount = rawQuizData.length;

        // ランダムシャッフル（デフォルトON）
        let pool = [...rawQuizData];
        if (toggleShuffle.checked) {
            for (let i = pool.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [pool[i], pool[j]] = [pool[j], pool[i]];
            }
        }

        // 指定された問題数だけ切り出す
        activeQuestions = pool.slice(0, requestedCount);

        currentIndex = 0;
        answeredCount = 0;
        correctCount = 0;
        updateStatsUI();

        startCard.style.display = 'none';
        resultCard.style.display = 'none';
        playWrapper.style.display = 'flex';

        showQuestion(currentIndex);
    }

    // --- 問題表示（フェーズ1: 出題中） ---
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

        // フェーズ1のみ表示
        phaseReading.style.display = 'block';
        phaseThinking.style.display = 'none';
        phaseAnswering.style.display = 'none';

        typewriterQuestionEl.textContent = '';
        typewriterQuestionEl.classList.add('typing');

        speakText(item.question);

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

    // --- フェーズ1 → フェーズ2：「分かった！」押下時（猶予タイム） ---
    btnBuzz.addEventListener('click', () => {
        stopTyping();
        stopSpeech();

        // 問題文は途中まで表示されたままストップし、「答えを表示」ボタンを出す
        phaseReading.style.display = 'none';
        phaseThinking.style.display = 'block';
    });

    // --- フェーズ2 → フェーズ3：「答えを表示」押下時 ---
    btnReveal.addEventListener('click', () => {
        const item = activeQuestions[currentIndex];

        // ここで残りの問題文を全文表示し、答えと○×ボタンを出す
        typewriterQuestionEl.textContent = item.question;
        playerAnswerText.textContent = item.answer;

        phaseThinking.style.display = 'none';
        phaseAnswering.style.display = 'block';
    });

    // --- フェーズ3：正解・不正解の選択 ---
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

    // --- ステータス更新 ---
    function updateStatsUI() {
        correctCountEl.textContent = correctCount;
        const rate = answeredCount === 0 ? 0 : (correctCount / answeredCount) * 100;
        accuracyRateEl.textContent = `${rate.toFixed(1)}%`;
    }

    // --- 全問終了画面 ---
    function showFinalResult() {
        stopTyping();
        stopSpeech();
        playWrapper.style.display = 'none';
        resultCard.style.display = 'flex';

        const rate = answeredCount === 0 ? 0 : (correctCount / answeredCount) * 100;
        document.getElementById('final-correct').textContent = correctCount;
        document.getElementById('final-total').textContent = answeredCount;
        document.getElementById('final-accuracy').textContent = `${rate.toFixed(1)}%`;
    }

    // --- ボタンイベント登録 ---
    btnStartQuiz.addEventListener('click', startQuizSession);
    btnRetrySame.addEventListener('click', startQuizSession);
    btnBackToSetup.addEventListener('click', showSetupScreen);
    btnResultToSetup.addEventListener('click', showSetupScreen);

    btnReplayTts.addEventListener('click', () => {
        if (activeQuestions[currentIndex]) {
            speakText(activeQuestions[currentIndex].question);
        }
    });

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