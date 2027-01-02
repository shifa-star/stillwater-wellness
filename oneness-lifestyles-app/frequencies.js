/* frequencies.js: intention picker, soft Web Audio tones, and teaching view.
   Sound starts only on tap, so iPhone Safari can unlock audio. */
(function () {
  "use strict";

  var CARRIER = 200;
  var FADE = 0.9;
  var DEFAULT_VOLUME = 0.32;
  var MAX_VOLUME = 0.7;
  var SILENT_WAV = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==";
  var STEP_GROUND_MS = 5 * 60 * 1000;
  var STEP_HEART_MS = 10 * 60 * 1000;

  var INTENTS = {
    grounding: {
      title: "Grounding and security",
      oils: "Galbanum, Angelica",
      tones: [
        { hz: 7.83, binaural: true, label: "7.83 Hz" },
        { hz: 174, binaural: false, label: "174 Hz" },
        { hz: 396, binaural: false, label: "396 Hz" }
      ]
    },
    clearing: {
      title: "Emotional clearing and change",
      oils: "Angelica, with a touch of Helichrysum",
      tones: [{ hz: 417, binaural: false, label: "417 Hz" }]
    },
    heart: {
      title: "Heart opening and peace",
      oils: "Rose or Helichrysum",
      tones: [{ hz: 528, binaural: false, label: "528 Hz" }]
    },
    harmony: {
      title: "Relational harmony",
      oils: "Rose, with Galbanum as an anchor",
      tones: [{ hz: 639, binaural: false, label: "639 Hz" }]
    },
    balanced: {
      title: "Balanced root to heart",
      oils: "Rose or Helichrysum, with Galbanum or Angelica",
      sequence: true,
      tones: [
        { hz: 7.83, binaural: true, label: "7.83 Hz" },
        { hz: 528, binaural: false, label: "528 Hz" }
      ]
    },
    environment: {
      title: "Environmental clearing",
      oils: "Galbanum, Angelica, or Juniper",
      tones: [
        { hz: 7.83, binaural: true, label: "7.83 Hz" },
        { hz: 417, binaural: false, label: "417 Hz" }
      ]
    }
  };

  var audioCtx = null;
  var masterGain = null;
  var fadeGain = null;
  var oscillators = [];
  var playing = false;
  var currentTone = null;
  var selectedIntent = null;
  var selectedToneIndex = 0;
  var sequenceTimer = null;
  var sequenceTick = null;
  var sequenceStep = 0;
  var sequenceEndsAt = 0;
  var volume = DEFAULT_VOLUME;

  var playerCard = document.getElementById("player-card");
  var playerTitle = document.getElementById("player-title");
  var playerOils = document.getElementById("player-oils");
  var freqChoice = document.getElementById("freq-choice");
  var playerNote = document.getElementById("player-note");
  var sequencePanel = document.getElementById("sequence-panel");
  var sequenceStatus = document.getElementById("sequence-status");
  var sequencePlay = document.getElementById("sequence-play");
  var sequenceSkip = document.getElementById("sequence-skip");
  var tonePlay = document.getElementById("tone-play");
  var toneVolume = document.getElementById("tone-volume");
  var playerLive = document.getElementById("player-live");
  var playStatus = document.getElementById("play-status");
  var silentUnlock = document.getElementById("silent-unlock");
  var analyser = null;

  function $(id) {
    return document.getElementById(id);
  }

  function ensureContext() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = volume;
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      masterGain.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    return audioCtx;
  }

  function unlockHtmlAudio() {
    if (!silentUnlock) return;
    try {
      if (!silentUnlock.getAttribute("src")) {
        silentUnlock.setAttribute("src", SILENT_WAV);
      }
      silentUnlock.muted = false;
      silentUnlock.volume = 0.01;
      var pending = silentUnlock.play();
      if (pending && typeof pending.catch === "function") {
        pending.catch(function () {});
      }
    } catch (err) {}
  }

  function kickSilentBuffer(ctx) {
    try {
      var buffer = ctx.createBuffer(1, 1, 22050);
      var source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch (err) {}
  }

  function unlockFromGesture() {
    unlockHtmlAudio();
    var ctx = ensureContext();
    if (!ctx) return null;
    try {
      if (typeof ctx.resume === "function") {
        ctx.resume();
      }
    } catch (err) {}
    kickSilentBuffer(ctx);
    return ctx;
  }

  function unlockThen(run) {
    var ctx = unlockFromGesture();
    if (!ctx) {
      setLive("This browser cannot play the tone.");
      return;
    }
    run();
    if (ctx.state !== "running" && typeof ctx.resume === "function") {
      ctx.resume().then(function () {
        if (ctx.state === "running" && playing && oscillators.length === 0 && currentTone) {
          startTone(currentTone);
        }
      }).catch(function () {
        setLive("Tap Play again to begin the tone.");
      });
    }
  }

  function setLive(text) {
    if (playerLive) playerLive.textContent = text || "";
  }

  function stopOscillators() {
    oscillators.forEach(function (osc) {
      try { osc.stop(); } catch (err) {}
      try { osc.disconnect(); } catch (err2) {}
    });
    oscillators = [];
    if (fadeGain) {
      try { fadeGain.disconnect(); } catch (err3) {}
      fadeGain = null;
    }
  }

  function fadeOutThen(done) {
    if (!audioCtx || !fadeGain) {
      stopOscillators();
      playing = false;
      if (done) done();
      return;
    }
    var now = audioCtx.currentTime;
    try {
      fadeGain.gain.cancelScheduledValues(now);
      fadeGain.gain.setValueAtTime(fadeGain.gain.value, now);
      fadeGain.gain.linearRampToValueAtTime(0.0001, now + FADE);
    } catch (err) {}
    window.setTimeout(function () {
      stopOscillators();
      playing = false;
      if (done) done();
    }, Math.round(FADE * 1000) + 40);
  }

  function startTone(tone) {
    var ctx = audioCtx;
    if (!ctx || !tone) return;
    stopOscillators();
    fadeGain = ctx.createGain();
    fadeGain.gain.value = 0.0001;
    fadeGain.connect(masterGain);

    if (tone.binaural) {
      var merger = ctx.createChannelMerger(2);
      var left = ctx.createOscillator();
      var right = ctx.createOscillator();
      var leftGain = ctx.createGain();
      var rightGain = ctx.createGain();
      left.type = "sine";
      right.type = "sine";
      left.frequency.value = CARRIER;
      right.frequency.value = CARRIER + Number(tone.hz);
      leftGain.gain.value = 1;
      rightGain.gain.value = 1;
      left.connect(leftGain);
      right.connect(rightGain);
      leftGain.connect(merger, 0, 0);
      rightGain.connect(merger, 0, 1);
      merger.connect(fadeGain);
      left.start();
      right.start();
      oscillators = [left, right];
    } else {
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = Number(tone.hz);
      osc.connect(fadeGain);
      osc.start();
      oscillators = [osc];
    }

    var now = ctx.currentTime;
    fadeGain.gain.setValueAtTime(0.0001, now);
    fadeGain.gain.linearRampToValueAtTime(1, now + FADE);
    playing = true;
    currentTone = tone;
    updatePlayButton();
  }

  function updatePlayButton() {
    if (tonePlay) {
      tonePlay.textContent = playing ? "Stop" : "Play";
      tonePlay.setAttribute("aria-pressed", playing ? "true" : "false");
    }
    if (playStatus) playStatus.hidden = !playing;
    if (playerCard) playerCard.classList.toggle("is-playing", playing);
    Array.prototype.forEach.call(document.querySelectorAll(".table-play"), function (btn) {
      var hz = Number(btn.getAttribute("data-play-hz"));
      var label = btn.getAttribute("data-label-hz") || (hz + " Hz");
      var active = playing && currentTone && currentTone.label === label;
      btn.textContent = active ? "Playing" : "Play";
    });
  }

  function selectedTone() {
    if (!selectedIntent) return currentTone;
    var intent = INTENTS[selectedIntent];
    if (!intent) return currentTone;
    return intent.tones[selectedToneIndex] || intent.tones[0];
  }

  function renderIntent(key) {
    var intent = INTENTS[key];
    if (!intent || !playerCard) return;
    selectedIntent = key;
    selectedToneIndex = 0;
    playerCard.hidden = false;
    playerTitle.textContent = intent.title;
    playerOils.textContent = "Featured oils: " + intent.oils;
    freqChoice.innerHTML = "";
    intent.tones.forEach(function (tone, index) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "freq-chip" + (index === 0 ? " is-current" : "");
      chip.textContent = tone.label;
      chip.setAttribute("data-tone-index", String(index));
      chip.addEventListener("click", function () {
        selectedToneIndex = index;
        Array.prototype.forEach.call(freqChoice.querySelectorAll(".freq-chip"), function (el, i) {
          el.classList.toggle("is-current", i === index);
        });
        updateNote(intent.tones[index]);
        if (playing && sequenceStep === 0) {
          unlockThen(function () { startTone(intent.tones[index]); });
        }
      });
      freqChoice.appendChild(chip);
    });
    sequencePanel.hidden = !intent.sequence;
    updateNote(intent.tones[0]);
    setLive(intent.title + ". " + intent.tones[0].label + ". Featured oils: " + intent.oils);
  }

  function updateNote(tone) {
    if (!playerNote) return;
    if (tone && tone.binaural) {
      var right = (CARRIER + Number(tone.hz)).toFixed(2).replace(/\.00$/, "");
      playerNote.hidden = false;
      playerNote.textContent = "Headphones help. This tone is offered as a binaural beat, " + CARRIER + " Hz in the left ear and " + right + " Hz in the right.";
    } else {
      playerNote.hidden = true;
    }
  }

  function clearSequenceTimers() {
    if (sequenceTimer) {
      window.clearTimeout(sequenceTimer);
      sequenceTimer = null;
    }
    if (sequenceTick) {
      window.clearInterval(sequenceTick);
      sequenceTick = null;
    }
  }

  function formatRemain(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var min = Math.floor(total / 60);
    var sec = total % 60;
    return min + ":" + (sec < 10 ? "0" : "") + sec;
  }

  function setSequenceStatus(text) {
    if (sequenceStatus) sequenceStatus.textContent = text;
  }

  function beginSequenceStep(step) {
    sequenceStep = step;
    if (sequenceSkip) sequenceSkip.hidden = step === 0 || step >= 3;
    if (step === 1) {
      selectedToneIndex = 0;
      startTone({ hz: 7.83, binaural: true, label: "7.83 Hz" });
      sequenceEndsAt = Date.now() + STEP_GROUND_MS;
      setSequenceStatus("Now: 5 minutes of 7.83 Hz with Galbanum inhalation. " + formatRemain(STEP_GROUND_MS) + " remaining.");
      setLive("Sequence: 7.83 Hz with Galbanum.");
      sequenceTimer = window.setTimeout(function () { beginSequenceStep(2); }, STEP_GROUND_MS);
    } else if (step === 2) {
      selectedToneIndex = 1;
      startTone({ hz: 528, binaural: false, label: "528 Hz" });
      sequenceEndsAt = Date.now() + STEP_HEART_MS;
      setSequenceStatus("Now: 10 minutes of 528 Hz with Rose. " + formatRemain(STEP_HEART_MS) + " remaining.");
      setLive("Sequence: 528 Hz with Rose.");
      sequenceTimer = window.setTimeout(function () { beginSequenceStep(3); }, STEP_HEART_MS);
    } else {
      fadeOutThen(function () {
        updatePlayButton();
        sequenceStep = 0;
        if (sequenceSkip) sequenceSkip.hidden = true;
        if (sequencePlay) sequencePlay.textContent = "Play sequence";
        setSequenceStatus("Quiet integration. Rest here, with no tone.");
        setLive("Quiet integration.");
      });
      return;
    }
    if (sequencePlay) sequencePlay.textContent = "Stop sequence";
    if (sequenceTick) window.clearInterval(sequenceTick);
    sequenceTick = window.setInterval(function () {
      var remain = sequenceEndsAt - Date.now();
      if (sequenceStep === 1) {
        setSequenceStatus("Now: 5 minutes of 7.83 Hz with Galbanum inhalation. " + formatRemain(remain) + " remaining.");
      } else if (sequenceStep === 2) {
        setSequenceStatus("Now: 10 minutes of 528 Hz with Rose. " + formatRemain(remain) + " remaining.");
      }
    }, 1000);
  }

  function stopSequence() {
    clearSequenceTimers();
    sequenceStep = 0;
    if (sequenceSkip) sequenceSkip.hidden = true;
    if (sequencePlay) sequencePlay.textContent = "Play sequence";
    setSequenceStatus("Ready to begin.");
    fadeOutThen(updatePlayButton);
    setLive("Sequence stopped.");
  }

  function playSelected() {
    var tone = selectedTone() || currentTone;
    if (!tone) return;
    unlockThen(function () {
      startTone(tone);
      setLive("Playing " + (tone.label || tone.hz + " Hz") + ".");
    });
  }

  function stopTone() {
    clearSequenceTimers();
    sequenceStep = 0;
    if (sequencePlay) sequencePlay.textContent = "Play sequence";
    if (sequenceSkip) sequenceSkip.hidden = true;
    fadeOutThen(function () {
      updatePlayButton();
      if (silentUnlock) {
        try { silentUnlock.pause(); } catch (err) {}
      }
      setLive("Tone stopped.");
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll(".intent-btn"), function (btn) {
    btn.addEventListener("click", function () {
      Array.prototype.forEach.call(document.querySelectorAll(".intent-btn"), function (el) {
        el.classList.toggle("is-current", el === btn);
      });
      if (playing) stopTone();
      renderIntent(btn.getAttribute("data-intent"));
    });
  });

  if (tonePlay) {
    tonePlay.addEventListener("click", function () {
      if (playing && sequenceStep === 0) {
        stopTone();
        return;
      }
      if (sequenceStep > 0) {
        stopSequence();
        return;
      }
      playSelected();
    });
  }

  if (toneVolume) {
    toneVolume.addEventListener("input", function () {
      var next = Number(toneVolume.value) / 100;
      if (isNaN(next)) next = DEFAULT_VOLUME;
      volume = Math.max(0, Math.min(MAX_VOLUME, next));
      toneVolume.setAttribute("aria-valuenow", toneVolume.value);
      if (masterGain) masterGain.gain.value = volume;
    });
  }

  if (sequencePlay) {
    sequencePlay.addEventListener("click", function () {
      if (sequenceStep > 0) {
        stopSequence();
        return;
      }
      unlockThen(function () {
        beginSequenceStep(1);
      });
    });
  }

  if (sequenceSkip) {
    sequenceSkip.addEventListener("click", function () {
      if (sequenceStep === 1) {
        clearSequenceTimers();
        unlockThen(function () { beginSequenceStep(2); });
      } else if (sequenceStep === 2) {
        clearSequenceTimers();
        beginSequenceStep(3);
      }
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll(".table-play"), function (btn) {
    btn.addEventListener("click", function () {
      var hz = Number(btn.getAttribute("data-play-hz"));
      var binaural = btn.getAttribute("data-binaural") === "true";
      var label = btn.getAttribute("data-label-hz") || (hz + " Hz");
      currentTone = { hz: hz, binaural: binaural, label: label };
      selectedIntent = null;
      if (playerCard) {
        playerCard.hidden = false;
        playerTitle.textContent = label;
        playerOils.textContent = "A core frequency from the table.";
        freqChoice.innerHTML = "";
        sequencePanel.hidden = true;
        updateNote(currentTone);
      }
      unlockThen(function () {
        startTone(currentTone);
        setLive("Playing " + label + ".");
        if (playerCard && playerCard.scrollIntoView) {
          playerCard.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });
  });

  window.addEventListener("pagehide", function () {
    clearSequenceTimers();
    stopOscillators();
    playing = false;
  });

  /* Teaching view */
  var teachingToggle = $("teaching-toggle");
  var teachingBar = $("teaching-bar");
  var teachingScroll = $("teaching-scroll");
  var teachingSteps = $("teaching-steps");
  var teachingStepNav = $("teaching-step-nav");
  var teachingPrev = $("teaching-prev");
  var teachingNext = $("teaching-next");
  var teachingStatus = $("teaching-step-status");
  var sections = Array.prototype.slice.call(document.querySelectorAll("[data-teach-section]"));
  var stepIndex = 0;
  var teachingOn = false;
  var stepsOn = false;

  function showStep(index) {
    stepIndex = Math.max(0, Math.min(sections.length - 1, index));
    sections.forEach(function (section, i) {
      section.classList.toggle("is-active", i === stepIndex);
    });
    if (teachingStatus) {
      teachingStatus.textContent = "Section " + (stepIndex + 1) + " of " + sections.length;
    }
    if (sections[stepIndex] && sections[stepIndex].scrollIntoView) {
      sections[stepIndex].scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function setTeaching(on) {
    teachingOn = on;
    document.body.classList.toggle("teaching-view", on);
    if (teachingToggle) teachingToggle.setAttribute("aria-pressed", on ? "true" : "false");
    if (teachingBar) teachingBar.hidden = !on;
    if (!on) {
      stepsOn = false;
      document.body.classList.remove("teaching-steps");
      sections.forEach(function (section) { section.classList.remove("is-active"); });
    }
  }

  function setSteps(on) {
    stepsOn = on;
    document.body.classList.toggle("teaching-steps", on);
    if (teachingScroll) {
      teachingScroll.classList.toggle("is-current", !on);
      teachingScroll.setAttribute("aria-pressed", on ? "false" : "true");
    }
    if (teachingSteps) {
      teachingSteps.classList.toggle("is-current", on);
      teachingSteps.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (teachingStepNav) teachingStepNav.hidden = !on;
    if (on) showStep(stepIndex);
    else sections.forEach(function (section) { section.classList.remove("is-active"); });
  }

  if (teachingToggle) {
    teachingToggle.addEventListener("click", function () {
      setTeaching(!teachingOn);
    });
  }
  if (teachingScroll) {
    teachingScroll.addEventListener("click", function () { setSteps(false); });
  }
  if (teachingSteps) {
    teachingSteps.addEventListener("click", function () { setSteps(true); });
  }
  if (teachingPrev) {
    teachingPrev.addEventListener("click", function () { showStep(stepIndex - 1); });
  }
  if (teachingNext) {
    teachingNext.addEventListener("click", function () { showStep(stepIndex + 1); });
  }

  window.FrequenciesPage = {
    intents: INTENTS,
    isPlaying: function () { return playing; },
    currentTone: function () { return currentTone; },
    audioState: function () { return audioCtx ? audioCtx.state : "none"; },
    volume: function () { return volume; },
    peak: function () {
      if (!analyser) return 0;
      var data = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(data);
      var peak = 0;
      for (var i = 0; i < data.length; i += 1) {
        var v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      return peak;
    }
  };
})();
