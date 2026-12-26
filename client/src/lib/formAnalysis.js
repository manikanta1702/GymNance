// Pose landmarks, joint angles, rep counting and simple form feedback.
// Uses MediaPipe Pose landmark indices.

export const SIDES = {
  left: {
    shoulder: 11,
    elbow: 13,
    wrist: 15,
    hip: 23,
    knee: 25,
    ankle: 27,
    foot: 31,
    ear: 7,
  },
  right: {
    shoulder: 12,
    elbow: 14,
    wrist: 16,
    hip: 24,
    knee: 26,
    ankle: 28,
    foot: 32,
    ear: 8,
  },
};

// Body lines to draw on the camera preview.
export const BODY_CONNECTIONS = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 31],
  [28, 32],
  [27, 29],
  [28, 30],
  [7, 11],
  [8, 12],
];

const BODY_POINTS = [...new Set(BODY_CONNECTIONS.flat())];

export function angleAt(a, b, c) {
  if (!a || !b || !c) return null;

  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);

  if (!m1 || !m2) return null;

  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export const NO_POSE_CUE = "Step back so your whole body is in view.";

// How sure the model must be that a joint is visible before a rep counts.
const MIN_VISIBILITY = 0.6;

// Joints that must be in view for each joint angle to be trusted.
const ANGLE_JOINTS = {
  knee: ["hip", "knee", "ankle"],
  hip: ["shoulder", "hip", "knee"],
  elbow: ["shoulder", "elbow", "wrist"],
  shoulder: ["elbow", "shoulder", "hip"],
  ankle: ["knee", "ankle", "foot"],
  body: ["shoulder", "hip", "ankle"],
};

// A phase must last this long before it can switch (ms).
const MIN_PHASE_MS = 250;

// Two counted reps must be at least this far apart (ms).
const MIN_REP_MS = 500;

function inView(pt) {
  if (!pt) return false;
  if ((pt.visibility ?? 0) < MIN_VISIBILITY) return false;
  return pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1;
}

// Forget the current rep when the body is not in view.
// A half rep seen later cannot count.
function losePose(state) {
  state.phase = null;
  state.phaseKnown = false;
  state.phaseAt = 0;
  state.nextPhase = null;
  state.nextAt = 0;
  state.motion = null;
  state.prevAngle = null;
}

const idle = (cue) => ({ cue, tone: "idle" });
const tip = (cue) => ({ cue, tone: "tip" });
const good = (cue) => ({ cue, tone: "good" });

// A pattern describes one movement type.
// - joint: the joint angle that drives the counter
// - low / high: angles that start and end one rep (hysteresis)
// - static: no rep count, only alignment feedback
const PATTERNS = {
  squat: {
    joint: "knee",
    label: "Knee angle",
    low: 105,
    high: 160,
    tip: "Stand side-on to the camera so your hips and knees are in view.",
    evaluate({ phase, motion, angle, angles, state }) {
      if (phase === "high") {
        return idle("Stand tall. Brace your core and lower down.");
      }
      if (angle > 100) {
        return motion === "opening"
          ? idle("Drive up and stand tall.")
          : tip("Go lower. Aim for thighs near parallel.");
      }
      if (angles.torso != null) {
        // Hysteresis keeps the tip steady when the torso hovers near the limit.
        if (angles.torso < 48) state.torsoWarning = true;
        else if (angles.torso > 60) state.torsoWarning = false;
        if (state.torsoWarning) return tip("Keep your chest up.");
      }
      return good("Good depth. Drive up through your feet.");
    },
  },

  leg_extension: {
    joint: "knee",
    label: "Knee angle",
    low: 110,
    high: 160,
    tip: "Sit side-on to the camera so it can see your knees.",
    evaluate({ phase }) {
      if (phase === "high") {
        return good("Good extension. Lower slowly.");
      }
      return tip("Extend your knees fully.");
    },
  },

  leg_curl: {
    joint: "knee",
    label: "Knee angle",
    low: 75,
    high: 160,
    tip: "Lie side-on to the camera so it can see your legs.",
    evaluate({ phase, motion, angle }) {
      if (phase === "low") {
        return motion === "opening"
          ? idle("Lower your heel slowly.")
          : good("Good curl. Lower your heel slowly.");
      }
      if (angle < 130 && motion === "closing") {
        return tip("Curl your heels toward your glutes.");
      }
      return idle("Lie face down and curl your heels toward your glutes.");
    },
  },

  hinge: {
    joint: "hip",
    label: "Hip angle",
    low: 100,
    high: 155,
    tip: "Stand side-on to the camera so it can see your hips and back.",
    evaluate({ phase, motion, angle, angles }) {
      if (phase === "high") {
        return idle("Stand tall. Push your hips back to start.");
      }
      if (angle > 110) {
        return motion === "opening"
          ? idle("Drive your hips forward.")
          : tip("Push your hips back and keep your back flat.");
      }
      if (angles.torso != null && angles.torso < 45) {
        return tip("Keep your chest up and your back flat.");
      }
      return good("Good hinge. Squeeze your glutes to stand.");
    },
  },

  push: {
    joint: "elbow",
    label: "Elbow angle",
    low: 90,
    high: 150,
    tip: "Keep your elbows and wrists in view. Use a side or 45-degree angle.",
    evaluate({ phase, motion, angle, angles, checkBody, rep }) {
      if (phase === "high") {
        return rep
          ? good("Good rep. Start the next one with control.")
          : idle("Start with arms extended. Lower with control.");
      }
      if (angle > 100) {
        return motion === "opening"
          ? idle("Press up to full lockout.")
          : tip("Lower more for full range.");
      }
      if (checkBody && angles.body != null && angles.body < 155) {
        return tip("Keep your body in a straight line.");
      }
      return good("Good depth. Press up and squeeze your chest.");
    },
  },

  pull: {
    joint: "elbow",
    label: "Elbow angle",
    low: 85,
    high: 150,
    tip: "Turn side-on or face the camera so your arm is in view.",
    evaluate({ phase, motion, angle, rep }) {
      if (phase === "high") {
        return rep
          ? good("Good rep. Lower slowly to a full stretch.")
          : idle("Start with arms extended. Pull with your back.");
      }
      if (angle > 100) {
        return motion === "opening"
          ? idle("Lower slowly to a full stretch.")
          : tip("Pull with your elbows, not your hands.");
      }
      return good("Good squeeze. Lower slowly.");
    },
  },

  curl: {
    joint: "elbow",
    label: "Elbow angle",
    low: 60,
    high: 150,
    tip: "Turn side-on to the camera so your elbow is in view.",
    evaluate({ phase, motion, angle, angles, state }) {
      if (phase === "high") {
        return idle("Arms straight. Curl up with control.");
      }
      if (angle > 70) {
        return motion === "opening"
          ? idle("Lower slowly.")
          : tip("Curl all the way up.");
      }
      if (
        state.baselineShoulder != null &&
        angles.shoulder != null &&
        Math.abs(angles.shoulder - state.baselineShoulder) > 22
      ) {
        return tip("Keep your elbows still.");
      }
      return good("Good squeeze. Lower slowly.");
    },
  },

  shoulder_raise: {
    joint: "shoulder",
    label: "Shoulder angle",
    low: 35,
    high: 80,
    tip: "Face the camera so it can see both arms.",
    evaluate({ phase, motion, angle }) {
      if (phase === "high") {
        return motion === "closing"
          ? idle("Lower with control.")
          : idle("Good height. Lower your arms slowly.");
      }
      if (motion === "closing") return idle("Lower with control.");
      if (angle > 60) return tip("Raise up to shoulder height.");
      return tip("Raise your arms out to shoulder height.");
    },
  },

  shoulder_press: {
    joint: "shoulder",
    label: "Shoulder angle",
    low: 70,
    high: 150,
    tip: "Face the camera or turn slightly side-on so your arms are in view.",
    evaluate({ phase, motion, angle, rep }) {
      if (phase === "high") {
        return rep
          ? good("Good lockout. Lower with control.")
          : idle("Locked out. Lower with control.");
      }
      if (motion === "closing") return idle("Lower with control.");
      if (angle > 110) return tip("Press up to lockout.");
      return tip("Press the weights overhead.");
    },
  },

  tricep: {
    joint: "elbow",
    label: "Elbow angle",
    low: 85,
    high: 155,
    tip: "Turn side-on to the camera so your elbow is in view.",
    evaluate({ phase, motion, angle, rep }) {
      if (phase === "high") {
        return rep
          ? good("Good extension. Bend slowly.")
          : idle("Arms straight. Bend your elbows slowly.");
      }
      if (motion === "opening") {
        return good("Good depth. Extend your arms fully.");
      }
      if (angle > 110) return idle("Bend your elbows slowly.");
      return good("Good depth. Extend your arms fully.");
    },
  },

  calf: {
    joint: "ankle",
    label: "Ankle angle",
    low: 100,
    high: 125,
    tip: "Stand side-on to the camera so your feet are in view.",
    evaluate({ phase, motion, angle, rep }) {
      if (phase === "high") {
        return rep
          ? good("Good raise. Lower your heels slowly.")
          : idle("Lower your heels slowly.");
      }
      if (motion === "closing") return idle("Lower your heels slowly.");
      if (angle > 112) return tip("Rise higher onto your toes.");
      return tip("Push up onto your toes.");
    },
  },

  plank: {
    joint: "body",
    label: "Body angle",
    static: true,
    tip: "Turn side-on to the camera so it can see your whole body.",
    evaluate({ angles }) {
      if (angles.body == null) return idle(NO_POSE_CUE);
      if (angles.body < 160) {
        return tip("Lift your hips. Keep your body in a straight line.");
      }
      if (angles.body > 195) {
        return tip("Lower your hips until your body is in line.");
      }
      return good("Good plank. Squeeze your core and breathe.");
    },
  },

  core: {
    joint: "hip",
    label: "Hip angle",
    low: 105,
    high: 150,
    tip: "Turn side-on to the camera so your torso is in view.",
    evaluate({ phase, motion, angle }) {
      if (phase === "high") return idle("Get into position and curl up.");
      if (angle > 115) {
        return motion === "opening"
          ? idle("Lower down with control.")
          : tip("Curl your abs and lift your shoulders.");
      }
      return good("Good crunch. Lower slowly.");
    },
  },

  cardio: {
    joint: "hip",
    label: "Hip angle",
    low: 95,
    high: 150,
    tip: "Stand side-on to the camera so your whole body is in view.",
    evaluate({ phase, motion, angle }) {
      if (phase === "high") {
        return idle("Keep moving. Stay light on your feet.");
      }
      if (angle > 105) {
        return motion === "opening"
          ? idle("Keep a steady rhythm.")
          : tip("Drive your knees up.");
      }
      return good("Good drive. Switch sides.");
    },
  },
};

const EXERCISE_PATTERNS = {
  push: [1, 2, 3, 4, 5, 6, 7],
  pushup: [8, 39],
  pull: [9, 10, 11, 12, 13, 14, 15, 16],
  squat: [17, 18, 19, 23, 24, 50],
  leg_extension: [20],
  leg_curl: [21],
  hinge: [22, 49],
  calf: [25],
  shoulder_press: [26, 27],
  shoulder_raise: [28, 29, 30, 31],
  curl: [32, 33, 34, 35],
  tricep: [36, 37, 38],
  plank: [40, 41],
  core: [42, 43, 44, 45, 46],
  cardio: [47, 48],
};

export function getPatternForExercise(exerciseId) {
  for (const [key, ids] of Object.entries(EXERCISE_PATTERNS)) {
    if (ids.includes(Number(exerciseId))) {
      if (key === "pushup") {
        return { ...PATTERNS.push, key: "pushup", checkBody: true };
      }
      return { ...PATTERNS[key], key };
    }
  }
  return { ...PATTERNS.squat, key: "squat" };
}

function chooseSide(lm, previous) {
  const score = (side) => {
    const s = SIDES[side];
    const scoreKeys = ["shoulder", "elbow", "hip", "knee"];
    return scoreKeys.reduce((sum, k) => sum + (lm[s[k]]?.visibility ?? 0), 0);
  };

  const left = score("left");
  const right = score("right");

  if (previous === "left" && left > 1.6) return "left";
  if (previous === "right" && right > 1.6) return "right";
  return left >= right ? "left" : "right";
}

// Analyze one pose frame. Mutates `state` (rep phase, side, reps) and returns
// the current feedback for the UI.
export function analyzePose(lm, exerciseId, state = {}) {
  const pattern = getPatternForExercise(exerciseId);
  const side = chooseSide(lm, state.side);
  state.side = side;

  const idx = SIDES[side];
  const p = {};
  for (const key of Object.keys(idx)) p[key] = lm[idx[key]];

  const angles = {
    knee: angleAt(p.hip, p.knee, p.ankle),
    hip: angleAt(p.shoulder, p.hip, p.knee),
    elbow: angleAt(p.shoulder, p.elbow, p.wrist),
    shoulder: angleAt(p.elbow, p.shoulder, p.hip),
    torso: angleAt(p.shoulder, p.hip, p.knee),
    body: angleAt(p.shoulder, p.hip, p.ankle),
    ankle: angleAt(p.knee, p.ankle, p.foot),
  };

  const angle = angles[pattern.joint];
  const needed = ANGLE_JOINTS[pattern.joint] || [];

  if (angle == null || !needed.every((key) => inView(p[key]))) {
    losePose(state);
    return {
      pose: false,
      cue: NO_POSE_CUE,
      tone: "idle",
      angle: null,
      label: pattern.label,
      tip: pattern.tip,
      reps: state.reps || 0,
      rep: 0,
    };
  }

  let motion = state.motion || null;
  if (state.prevAngle != null) {
    const delta = angle - state.prevAngle;
    if (Math.abs(delta) > 1.2) {
      motion = delta > 0 ? "opening" : "closing";
    }
  }

  let rep = 0;
  let phase = state.phase ?? null;
  const now = performance.now();

  if (!pattern.static) {
    if (phase == null) {
      if (angle < pattern.low) {
        phase = "low";
        state.phaseKnown = true;
      } else if (angle > pattern.high) {
        phase = "high";
        state.phaseKnown = true;
      } else {
        phase = angle < (pattern.low + pattern.high) / 2 ? "low" : "high";
        state.phaseKnown = false;
      }
      state.phaseAt = now;
    }

    let next = phase;
    if (angle < pattern.low) next = "low";
    else if (angle > pattern.high) next = "high";

    // Switch phase only after the new angle stays held for a short time.
    if (next === phase) {
      state.nextPhase = null;
      state.nextAt = 0;
    } else {
      if (state.nextPhase !== next) {
        state.nextPhase = next;
        state.nextAt = now;
      } else if (now - (state.nextAt || 0) >= MIN_PHASE_MS) {
        if (
          state.phaseKnown &&
          phase === "low" &&
          next === "high" &&
          now - (state.lastRepAt || 0) >= MIN_REP_MS
        ) {
          rep = 1;
          state.lastRepAt = now;
        }
        if (next === "low") state.baselineShoulder = angles.shoulder;
        state.phaseKnown = true;
        phase = next;
        state.phaseAt = now;
        state.nextPhase = null;
        state.nextAt = 0;
      }
    }

    state.phase = phase;
    if (!state.phaseAt) state.phaseAt = now;
  }

  const result = pattern.evaluate({
    phase,
    motion,
    angle,
    angles,
    state,
    rep,
    checkBody: pattern.checkBody,
  });

  state.motion = motion;
  state.prevAngle = angle;
  state.reps = (state.reps || 0) + rep;

  return {
    pose: true,
    cue: result.cue,
    tone: result.tone,
    angle: Math.round(angle),
    label: pattern.label,
    tip: pattern.tip,
    phase: pattern.static ? null : phase,
    reps: state.reps,
    rep,
  };
}

// Draw pose landmarks on the overlay canvas. Mirrors x for selfie view.
export function drawPose(canvas, landmarks, mirror) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (!landmarks) return;

  const x = (pt) => (mirror ? 1 - pt.x : pt.x) * w;
  const y = (pt) => pt.y * h;
  const visible = (pt) => (pt.visibility ?? 1) >= 0.45;

  ctx.lineWidth = Math.max(3, w * 0.007);
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.9)";
  ctx.beginPath();

  for (const [a, b] of BODY_CONNECTIONS) {
    const pa = landmarks[a];
    const pb = landmarks[b];
    if (!pa || !pb || !visible(pa) || !visible(pb)) continue;
    ctx.moveTo(x(pa), y(pa));
    ctx.lineTo(x(pb), y(pb));
  }
  ctx.stroke();

  ctx.fillStyle = "#F7F3EA";
  ctx.strokeStyle = "#070609";
  ctx.lineWidth = Math.max(1.5, w * 0.003);

  for (const i of BODY_POINTS) {
    const pt = landmarks[i];
    if (!pt || !visible(pt)) continue;
    ctx.beginPath();
    ctx.arc(x(pt), y(pt), Math.max(3, w * 0.007), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
