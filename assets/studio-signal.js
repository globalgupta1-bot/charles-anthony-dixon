(() => {
  "use strict";

  const deck = document.querySelector(".game-content");
  const cueCount = document.querySelector("#cue-count");
  const scoreCount = document.querySelector("#score-count");
  const soundToggle = document.querySelector("#sound-toggle");
  const timingToggle = document.querySelector("#timing-toggle");
  const meter = document.querySelector("#meter");
  const pulse = document.querySelector("#pulse");
  const cueWord = document.querySelector("#cue-word");
  const feedback = document.querySelector("#feedback");
  const feedbackTitle = document.querySelector("#feedback-title");
  const feedbackDetail = document.querySelector("#feedback-detail");
  const pauseButton = document.querySelector("#pause-button");
  const actionButton = document.querySelector("#action-button");

  const arrivalTimes = [1560, 3220, 5000, 6690, 8320, 10110, 11810, 13620];
  const standardTiming = { rate: 1, travel: 1160, perfect: 95, good: 215 };
  const easierTiming = { rate: 1.28, travel: 1490, perfect: 190, good: 395 };
  const maxScore = arrivalTimes.length * 100;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;

  let timing = standardTiming;
  let status = "ready";
  let score = 0;
  let hits = 0;
  let cueIndex = 0;
  let cueSoundPlayed = false;
  let startTime = 0;
  let pausedAt = 0;
  let finishAt = Infinity;
  let rafId = 0;
  let audio = null;
  let soundOn = false;
  let useEasierTiming = false;

  function showFeedback(title, detail, result = "") {
    feedback.dataset.result = result;
    feedbackTitle.textContent = title;
    feedbackDetail.textContent = detail;
  }

  function showPhase(phase, word = "") {
    if (meter.dataset.phase !== phase) meter.dataset.phase = phase;
    if (cueWord.textContent !== word) cueWord.textContent = word;
  }

  function setActionState() {
    const labels = {
      ready: "Start round",
      playing: "Catch pulse",
      paused: "Resume",
      complete: "Play again",
    };
    actionButton.textContent = labels[status];
    pauseButton.disabled = status !== "playing";
    timingToggle.disabled = status === "playing" || status === "paused";
  }

  function updateScore() {
    cueCount.firstChild.nodeValue = `${cueIndex} `;
    scoreCount.firstChild.nodeValue = `${score} `;
  }

  function playTone(frequency, volume = 0.09) {
    if (!soundOn || audio?.state !== "running") return;
    const time = audio.currentTime;
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.14);
  }

  function toggleSound() {
    if (!soundOn) {
      try {
        audio ??= new AudioEngine();
        audio.resume().catch(() => {
          soundOn = false;
          soundToggle.setAttribute("aria-pressed", "false");
        });
      } catch {
        soundToggle.disabled = true;
        return;
      }
    }
    soundOn = !soundOn;
    soundToggle.setAttribute("aria-pressed", String(soundOn));
  }

  function advanceCue(elapsed, result) {
    const nextCue = cueIndex + 1;
    const award = result === "perfect" ? 100 : result === "caught" ? 50 : 0;

    if (award) {
      hits += 1;
      score += award;
      playTone(result === "perfect" ? 784 : 659, 0.065);
      showFeedback(result === "perfect" ? "Perfect" : "Caught", `+${award} points`, "hit");
    } else {
      const title = result === "early" ? "Too early" : "Missed";
      const message = nextCue < arrivalTimes.length ? "Watch for the next pulse." : "Last pulse complete.";
      showFeedback(title, message);
    }

    cueIndex = nextCue;
    cueSoundPlayed = false;
    pulse.hidden = true;
    showPhase("waiting");
    updateScore();
    if (cueIndex === arrivalTimes.length) finishAt = elapsed + 520;
  }

  function finishRound() {
    status = "complete";
    pulse.hidden = true;
    showPhase("complete", "Done");
    showFeedback("Round complete", `${hits} of ${arrivalTimes.length} pulses caught · ${score} of ${maxScore} points`);
    setActionState();
  }

  function draw(elapsed) {
    while (cueIndex < arrivalTimes.length && elapsed > arrivalTimes[cueIndex] * timing.rate + timing.good) {
      advanceCue(elapsed, "missed");
    }

    if (cueIndex === arrivalTimes.length) {
      if (elapsed >= finishAt) finishRound();
      return;
    }

    const offset = elapsed - arrivalTimes[cueIndex] * timing.rate;
    if (offset < -timing.travel) {
      pulse.hidden = true;
      showPhase("waiting", "Ready");
      return;
    }

    const percent = 50 + 46 * offset / timing.travel;
    pulse.hidden = false;
    pulse.style.left = `${percent}%`;
    if (Math.abs(offset) <= timing.perfect) {
      showPhase("now", "Tap");
    } else {
      showPhase("approach", offset < 0 ? "Get set" : "");
    }
    if (!cueSoundPlayed && offset >= 0) {
      cueSoundPlayed = true;
      playTone(465);
    }
  }

  function frame(now) {
    if (status !== "playing") return;
    draw(now - startTime);
    if (status === "playing") rafId = requestAnimationFrame(frame);
  }

  function startRound() {
    timing = useEasierTiming ? easierTiming : standardTiming;
    status = "playing";
    score = 0;
    hits = 0;
    cueIndex = 0;
    cueSoundPlayed = false;
    startTime = performance.now();
    finishAt = Infinity;
    updateScore();
    setActionState();
    showFeedback("Round started", "Tap as the pulse reaches the center.");
    frame(startTime);
  }

  function pauseRound(moveFocus) {
    if (status !== "playing") return;
    status = "paused";
    pausedAt = performance.now() - startTime;
    cancelAnimationFrame(rafId);
    showPhase("paused", "Paused");
    showFeedback("Round paused", "Resume when you’re ready.");
    setActionState();
    if (moveFocus) actionButton.focus();
  }

  function resumeRound() {
    status = "playing";
    startTime = performance.now() - pausedAt;
    setActionState();
    showFeedback("Round resumed", "Catch the next pulse.");
    frame(startTime + pausedAt);
  }

  function catchPulse() {
    const elapsed = performance.now() - startTime;
    draw(elapsed);
    if (cueIndex === arrivalTimes.length) return;
    const offset = elapsed - arrivalTimes[cueIndex] * timing.rate;
    if (offset < -timing.travel) return;
    if (Math.abs(offset) <= timing.perfect) {
      advanceCue(elapsed, "perfect");
    } else if (Math.abs(offset) <= timing.good) {
      advanceCue(elapsed, "caught");
    } else {
      advanceCue(elapsed, "early");
    }
  }

  function act() {
    if (status === "playing") catchPulse();
    else if (status === "paused") resumeRound();
    else startRound();
  }

  timingToggle.addEventListener("click", () => {
    useEasierTiming = !useEasierTiming;
    timingToggle.setAttribute("aria-pressed", String(useEasierTiming));
  });
  soundToggle.addEventListener("click", toggleSound);
  soundToggle.disabled = !AudioEngine;
  pauseButton.addEventListener("click", () => pauseRound(true));
  actionButton.addEventListener("click", act);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseRound(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.key === "Escape" && status === "playing") {
      event.preventDefault();
      if (!event.repeat) pauseRound(true);
      return;
    }
    if (event.code !== "Space" && event.key !== " ") return;
    if (event.target !== actionButton && event.target.closest?.("a,button,input,select,textarea,summary")) return;
    event.preventDefault();
    if (!event.repeat) act();
  });

  showPhase("idle");
  deck.hidden = false;
})();
