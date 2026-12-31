import { useEffect, useRef, useState } from "react";
import { transcribe } from "../services/speechService";
export function useSpeechToText(language, insert, notify) {
  const [state, set] = useState("idle"),
    [error, shake] = useState(0),
    job = useRef(),
    bars = useRef(),
    detected = useRef();
  function release(j) {
    cancelAnimationFrame(j.frame);
    j.stream?.getTracks().forEach((t) => t.stop());
    j.ctx?.close().catch(() => {});
    j.ctx = null;
  }
  function cancel() {
    const j = job.current;
    job.current = null;
    if (j) {
      j.ctrl.abort();
      if (j.rec?.state === "recording") j.rec.stop();
      release(j);
    }
    set("idle");
  }
  useEffect(() => cancel, []);
  async function start() {
    if (job.current) return;
    const j = (job.current = { ctrl: new AbortController(), parts: [] });
    function fail(e) {
      if (j === job.current) {
        cancel();
        shake((x) => x + 1);
        notify(
          {
            NotAllowedError:
              "Microphone access denied. Allow it in browser settings.",
            NotFoundError: "No microphone detected.",
            NotReadableError: "Microphone in use or unavailable.",
          }[e.name] || e.message,
        );
      }
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error(
          "Microphone requires HTTPS or localhost and a supported browser.",
        );
      set("requesting");
      j.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (j !== job.current) return release(j);
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!mimeType)
        throw Error("This browser has no supported recording format.");
      const rec = (j.rec = new MediaRecorder(j.stream, { mimeType }));
      rec.ondataavailable = (e) => j.parts.push(e.data);
      rec.onerror = (e) => fail(e.error);
      rec.onstop = async () => {
        if (j !== job.current) return;
        release(j);
        set("transcribing");
        try {
          let r = await transcribe(
            new Blob(j.parts, { type: mimeType }),
            language,
            j.ctrl.signal,
          );
          if (j === job.current) {
            detected.current = r.detected_language;
            insert(r.text.trim());
            cancel();
          }
        } catch (e) {
          fail(e);
        }
      };
      rec.start();
      set("recording");
      if (window.AudioContext) {
        const ctx = (j.ctx = new AudioContext()),
          a = ctx.createAnalyser();
        a.fftSize = 256;
        ctx.createMediaStreamSource(j.stream).connect(a);
        let arr = new Uint8Array(a.frequencyBinCount);
        function draw() {
          a.getByteFrequencyData(arr);
          Array.from(bars.current?.children || []).forEach(
            (b, i) =>
              (b.style.transform =
                "scaleY(" + (0.12 + arr[2 + i * 2] / 265) + ")"),
          );
          j.frame = requestAnimationFrame(draw);
        }
        draw();
      }
    } catch (e) {
      fail(e);
    }
  }
  return {
    state,
    error,
    start,
    stop: () => {
      if (job.current?.rec?.state === "recording") job.current.rec.stop();
    },
    cancel,
    bars,
    detected,
  };
}
