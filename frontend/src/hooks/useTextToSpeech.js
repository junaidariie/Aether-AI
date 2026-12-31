import { useRef, useEffect, useState } from "react";
import { speak, plain } from "../services/speechService";

// Decode a separate copy for visualization. Native audio playback does not
// depend on the analyser or on support for a particular Web Audio codec.
async function prepareWave(job, blob) {
  if (
    !window.OfflineAudioContext ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  try {
    const ctx = new OfflineAudioContext(1, 1, 12000);
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    if (!job.ctrl.signal.aborted)
      job.signal = {
        samples: buffer.getChannelData(0),
        rate: buffer.sampleRate,
      };
  } catch {
    /* Keep the playback-state animation when decoding is unavailable. */
  }
}
export function useTextToSpeech(settings, notify) {
  const [state, set] = useState({}),
    ref = useRef();
  function stop() {
    const prev = ref.current;
    ref.current = null;
    prev?.ctrl.abort();
    if (prev?.audio) {
      prev.audio.onended =
        prev.audio.onerror =
        prev.audio.onpause =
        prev.audio.onplaying =
          null;
      prev.audio.pause();
      URL.revokeObjectURL(prev.url);
    }
    prev?.local?.stop();
    set({});
  }
  useEffect(() => stop, []);
  function adjust(a) {
    a.playbackRate = Number(settings.speed);
    a.volume = Math.max(0, Math.min(1, settings.volume));
  }
  useEffect(() => {
    if (ref.current?.audio) adjust(ref.current.audio);
  }, [settings.speed, settings.volume]);
  async function play(m) {
    const current = ref.current;
    if (current?.id === m.id) {
      if (!current.audio && !current.local) return stop();
      if (state.mode === "playing") {
        current.local ? current.local.pause() : current.audio.pause();
        set({ id: m.id, mode: "paused" });
      } else {
        try {
          if (current.local) current.local.resume();
          else await current.audio.play();
          if (ref.current === current) set({ id: m.id, mode: "playing" });
        } catch {
          if (ref.current === current) {
            stop();
            notify("Playback unavailable.");
          }
        }
      }
      return;
    }
    stop();
    const job = (ref.current = { id: m.id, ctrl: new AbortController() });
    function mode(value) {
      if (job === ref.current) set({ id: m.id, mode: value });
    }
    function finish() {
      if (job === ref.current) stop();
    }
    function fail(msg) {
      if (job === ref.current) {
        stop();
        notify(msg);
      }
    }
    mode("busy");
    try {
      if (typeof __AETHER_DEMO__ !== "undefined" && __AETHER_DEMO__) {
        const { readSample } = await import("../demo");
        if (job !== ref.current) return;
        job.local = readSample(plain(m.content), settings, finish, notify);
        mode("playing");
        return;
      }
      const blob = await speak(m.content, settings, job.ctrl.signal);
      if (job !== ref.current) return;
      job.url = URL.createObjectURL(blob);
      const audio = (job.audio = new Audio(job.url));
      adjust(audio);
      audio.onended = finish;
      audio.onpause = () => mode("paused");
      audio.onplaying = () => mode("playing");
      audio.onerror = () => fail("Audio could not be played.");
      void prepareWave(job, blob);
      await audio.play();
      if (!audio.paused) mode("playing");
    } catch (e) {
      fail(e.message);
    }
  }
  return { ...state, play, stop, player: ref };
}
