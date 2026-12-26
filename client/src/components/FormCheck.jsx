import { useCallback, useEffect, useRef, useState } from "react";
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  Activity,
  Camera,
  CameraOff,
  CheckCircle2,
  RotateCcw,
  SwitchCamera,
  TriangleAlert,
} from "lucide-react";

import {
  NO_POSE_CUE,
  analyzePose,
  drawPose,
  getPatternForExercise,
} from "../lib/formAnalysis";

const WASM_PATH = "/mediapipe/wasm";
const MODEL_PATH = "/models/pose_landmarker_lite.task";

function buildLandmarker(vision, delegate) {
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

async function createLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(WASM_PATH);

  try {
    return await buildLandmarker(vision, "GPU");
  } catch {
    // Some phones and older browsers cannot use the GPU delegate.
    return await buildLandmarker(vision, "CPU");
  }
}

function cameraErrorMessage(error) {
  switch (error?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access is blocked. Allow camera access in your browser, then try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera was found on this device.";
    case "NotReadableError":
      return "The camera is busy. Close other apps that use it, then try again.";
    case "NotSupportedError":
      return "This browser cannot use the camera here. Open the page on localhost or HTTPS.";
    default:
      return "Could not start the camera. Check camera permission and try again.";
  }
}

const toneBox = {
  good: "border-emerald-400/25 bg-emerald-400/[0.06]",
  tip: "border-amber-400/25 bg-amber-400/[0.06]",
  idle: "border-white/[0.08] bg-white/[0.025]",
};

const toneText = {
  good: "text-emerald-300",
  tip: "text-amber-300",
  idle: "text-[#8F8998]",
};

export default function FormCheck({ exercise }) {
  const exerciseIdRef = useRef(exercise.id);
  exerciseIdRef.current = exercise.id;

  const patternTip = getPatternForExercise(exercise.id).tip;

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const analysisRef = useRef({});
  const lastTimeRef = useRef(-1);
  const facingRef = useRef("user");
  const uiRef = useRef({ cue: "", tone: "idle", lastPush: 0 });
  const detectErrorsRef = useRef(0);
  const cpuTriedRef = useRef(false);
  const switchingRef = useRef(false);
  const aliveRef = useRef(true);

  const [status, setStatus] = useState("idle"); // idle | requesting | on | error
  const [error, setError] = useState("");
  const [modelStatus, setModelStatus] = useState("loading");
  const [facing, setFacing] = useState("user");
  const [ratio, setRatio] = useState(16 / 9);
  const [feedback, setFeedback] = useState({
    pose: false,
    cue: "Turn on your camera to start.",
    tone: "idle",
    angle: null,
    label: "",
    reps: 0,
    phase: null,
  });

  function stopStream() {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  // If the GPU model cannot process frames, rebuild it on the CPU.
  async function switchToCpu() {
    if (switchingRef.current || cpuTriedRef.current) return;

    switchingRef.current = true;
    cpuTriedRef.current = true;
    detectErrorsRef.current = 0;

    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
      const cpu = await buildLandmarker(vision, "CPU");

      if (!aliveRef.current) {
        cpu.close?.();
        return;
      }

      const old = landmarkerRef.current;
      landmarkerRef.current = cpu;

      if (old) {
        try {
          old.close?.();
        } catch {
          // Ignore close errors.
        }
      }
    } catch {
      // Keep the camera running. The UI shows the model message.
    } finally {
      switchingRef.current = false;
    }
  }

  function startLoop() {
    cancelAnimationFrame(rafRef.current);

    const tick = () => {
      rafRef.current = requestAnimationFrame(tick);

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 360;
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }

      if (video.currentTime === lastTimeRef.current) return;
      lastTimeRef.current = video.currentTime;

      const landmarker = landmarkerRef.current;
      let landmarks = null;
      if (landmarker) {
        try {
          const result = landmarker.detectForVideo(video, performance.now());
          landmarks = result?.landmarks?.[0] || null;
          detectErrorsRef.current = 0;
        } catch {
          landmarks = null;
          detectErrorsRef.current += 1;
          if (detectErrorsRef.current >= 5) {
            switchToCpu();
          }
        }
      }

      drawPose(canvas, landmarks, facingRef.current === "user");

      if (!landmarker) return;

      const now = performance.now();
      const prev = uiRef.current;

      if (landmarks) {
        const out = analyzePose(landmarks, exerciseIdRef.current, analysisRef.current);

        if (
          out.cue !== prev.cue ||
          out.tone !== prev.tone ||
          out.rep > 0 ||
          now - prev.lastPush > 250
        ) {
          uiRef.current = { cue: out.cue, tone: out.tone, lastPush: now };
          setFeedback({
            pose: out.pose,
            cue: out.cue,
            tone: out.tone,
            angle: out.angle,
            label: out.label,
            reps: out.reps,
            phase: out.phase,
          });
        }
      } else if (prev.cue !== NO_POSE_CUE) {
        uiRef.current = { cue: NO_POSE_CUE, tone: "idle", lastPush: now };
        setFeedback((f) => ({
          ...f,
          pose: false,
          cue: NO_POSE_CUE,
          tone: "idle",
          angle: null,
          phase: null,
        }));
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  async function startCamera(mode) {
    setError("");
    setStatus("requesting");
    stopStream();
    facingRef.current = mode;
    setFacing(mode);
    analysisRef.current = {};
    lastTimeRef.current = -1;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        const notSupported = new Error("Camera API not available");
        notSupported.name = "NotSupportedError";
        throw notSupported;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: mode === "user" ? "user" : { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = stream;
      await video.play();

      if (video.videoWidth && video.videoHeight) {
        setRatio(video.videoWidth / video.videoHeight);
      }

      uiRef.current = { cue: "Get into position.", tone: "idle", lastPush: 0 };
      setStatus("on");
      setFeedback((f) => ({
        ...f,
        pose: false,
        cue: "Get into position.",
        tone: "idle",
        angle: null,
        reps: 0,
        phase: null,
      }));
      startLoop();
    } catch (err) {
      stopStream();
      setStatus("error");
      setError(cameraErrorMessage(err));
      setFeedback((f) => ({
        ...f,
        pose: false,
        cue: "Camera is off.",
        tone: "idle",
        angle: null,
      }));
    }
  }

  function stopCamera() {
    stopStream();
    setStatus("idle");
    uiRef.current = { cue: "Camera is off.", tone: "idle", lastPush: 0 };
    setFeedback((f) => ({
      ...f,
      pose: false,
      cue: "Camera is off.",
      tone: "idle",
      angle: null,
      phase: null,
    }));
  }

  function flipCamera() {
    startCamera(facing === "user" ? "environment" : "user");
  }

  function resetReps() {
    analysisRef.current = {
      side: analysisRef.current.side,
      reps: 0,
      phase: null,
      phaseKnown: false,
    };
    setFeedback((f) => ({ ...f, reps: 0 }));
  }

  const handleMetadata = useCallback(() => {
    const video = videoRef.current;
    if (video?.videoWidth && video?.videoHeight) {
      setRatio(video.videoWidth / video.videoHeight);
    }
  }, []);

  // Load the pose model once, and clean up on unmount.
  useEffect(() => {
    let cancelled = false;
    let instance = null;
    aliveRef.current = true;

    createLandmarker()
      .then((created) => {
        instance = created;
        if (cancelled) {
          created.close?.();
          return;
        }
        landmarkerRef.current = created;
        setModelStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setModelStatus("error");
      });

    return () => {
      cancelled = true;
      aliveRef.current = false;
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      const active = landmarkerRef.current;
      landmarkerRef.current = null;
      for (const inst of new Set([active, instance])) {
        if (inst) {
          try {
            inst.close?.();
          } catch {
            // Ignore close errors.
          }
        }
      }
    };
  }, []);

  const tone = feedback.tone || "idle";
  const isOn = status === "on";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_0.9fr]">
      {/* Camera side */}
      <div>
        <div
          className="relative mx-auto w-full overflow-hidden rounded-3xl border border-[#D4AF37]/15 bg-black"
          style={{
            aspectRatio: `${ratio}`,
            maxWidth: `min(100%, calc(70vh * ${ratio}))`,
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            onLoadedMetadata={handleMetadata}
            className={`h-full w-full object-cover ${
              facing === "user" ? "-scale-x-100" : ""
            } ${isOn ? "opacity-100" : "opacity-0"}`}
          />

          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {isOn && (
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-red-400/30 bg-black/60 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-red-300 backdrop-blur">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" />
              Live
            </div>
          )}

          {isOn && modelStatus !== "ready" && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#D4AF37]/20 bg-black/70 px-4 py-2 text-xs text-[#D4AF37] backdrop-blur">
              {modelStatus === "error"
                ? "AI model could not load. Reload the page."
                : "Loading AI model..."}
            </div>
          )}

          {!isOn && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/20 bg-[#D4AF37]/10">
                <Camera size={24} className="text-[#D4AF37]" />
              </div>

              {status === "requesting" ? (
                <p className="mt-4 text-sm text-[#8F8998]">
                  Waiting for camera permission...
                </p>
              ) : (
                <>
                  <h3 className="mt-4 text-lg font-bold">Turn on your camera</h3>

                  <p className="mt-1 max-w-sm text-sm text-[#8F8998]">
                    Stand side-on so your whole body is in view. Your video
                    stays on your device.
                  </p>

                  {status === "error" && (
                    <p className="mt-3 max-w-sm rounded-xl border border-red-400/20 bg-red-400/[0.06] px-4 py-2 text-xs text-red-300">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => startCamera("user")}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A]"
                  >
                    <Camera size={17} />
                    Start Camera
                  </button>

                  <p className="mt-3 max-w-xs text-[11px] text-[#5E5964]">
                    On a phone, open this page over HTTPS so the browser allows
                    camera access.
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {isOn && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-sm text-[#8F8998] transition hover:text-[#F7F3EA]"
            >
              <CameraOff size={16} />
              Stop Camera
            </button>

            <button
              type="button"
              onClick={flipCamera}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-sm text-[#8F8998] transition hover:text-[#F7F3EA]"
            >
              <SwitchCamera size={16} />
              Flip Camera
            </button>

            <button
              type="button"
              onClick={resetReps}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-sm text-[#8F8998] transition hover:text-[#F7F3EA]"
            >
              <RotateCcw size={16} />
              Reset Reps
            </button>
          </div>
        )}
      </div>

      {/* Feedback side */}
      <div className="flex flex-col gap-4">
        {/* Rep counter */}
        <div className="rounded-3xl border border-[#D4AF37]/15 bg-gradient-to-br from-[#D4AF37]/10 via-white/[0.025] to-purple-900/10 p-6">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
            Reps
          </p>

          <div className="mt-2 flex items-end justify-between gap-4">
            <p className="text-5xl font-black leading-none text-[#F7F3EA]">
              {feedback.reps || 0}
            </p>

            {feedback.angle != null && (
              <p className="text-right text-xs text-[#8F8998]">
                <span className="block text-[10px] uppercase tracking-wider text-[#5E5964]">
                  {feedback.label || "Joint angle"}
                </span>
                {feedback.angle}°
              </p>
            )}
          </div>
        </div>

        {/* Live feedback */}
        <div
          className={`rounded-3xl border p-6 transition-colors ${toneBox[tone]}`}
        >
          <p
            className={`text-[10px] uppercase tracking-[0.2em] ${toneText[tone]}`}
          >
            Form feedback
          </p>

          <div className="mt-3 flex items-start gap-3">
            {tone === "good" ? (
              <CheckCircle2
                size={20}
                className="mt-0.5 shrink-0 text-emerald-300"
              />
            ) : tone === "tip" ? (
              <TriangleAlert
                size={20}
                className="mt-0.5 shrink-0 text-amber-300"
              />
            ) : (
              <Activity
                size={20}
                className="mt-0.5 shrink-0 text-[#8F8998]"
              />
            )}

            <p className="text-sm font-semibold leading-relaxed text-[#F7F3EA]">
              {feedback.cue}
            </p>
          </div>

          {modelStatus === "loading" && (
            <p className="mt-4 text-xs text-[#8F8998]">
              Loading the AI pose model. This can take a few seconds on the
              first visit.
            </p>
          )}
        </div>

        {/* Tips */}
        <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#D4AF37]">
            Camera setup
          </p>

          <p className="mt-3 text-sm leading-relaxed text-[#8F8998]">
            {patternTip}
          </p>

          <p className="mt-3 text-sm leading-relaxed text-[#8F8998]">
            Keep the light in front of you. Stay about 2 to 3 metres from the
            camera. Do not cover the camera with your hands.
          </p>

          <p className="mt-4 rounded-2xl border border-white/[0.06] bg-black/20 p-4 text-xs leading-relaxed text-[#5E5964]">
            AI form feedback is a simple guide, not medical advice. Stop if you
            feel pain. Use a spotter for heavy lifts.
          </p>
        </div>
      </div>
    </div>
  );
}
