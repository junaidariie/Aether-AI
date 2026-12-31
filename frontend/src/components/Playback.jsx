import { useEffect, useRef } from "react";
import { motion as M, useReducedMotion } from "motion/react";
import { Volume2, Pause, Play, Square, LoaderCircle } from "lucide-react";
import { Swap, spring } from "./motion";

function Wave({ player, playing }) {
  const bars = useRef(),
    quiet = useReducedMotion();
  useEffect(() => {
    if (!playing || quiet) return;
    let frame;
    const nodes = Array.from(bars.current.children);
    function render(now) {
      const j = player.current,
        signal = j?.signal,
        audio = j?.audio;
      const sample = Math.floor(
        (audio?.currentTime || 0) * (signal?.rate || 0),
      );
      nodes.forEach((node, i) => {
        let h;
        if (signal) {
          const from = sample + (i - 6) * 90;
          let sum = 0;
          for (let k = 0; k < 90; k += 3) {
            const value = signal.samples[from + k] || 0;
            sum += value * value;
          }
          h = Math.min(1, 0.13 + Math.sqrt(sum / 30) * 4.5);
        } else
          h =
            0.18 +
            0.68 *
              Math.abs(
                Math.sin(i * 1.45 + now * 0.008) *
                  Math.cos(i * 0.21 - now * 0.005),
              );
        node.style.transform = "scaleY(" + h + ")";
      });
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [player, playing, quiet]);
  return (
    <span ref={bars} className="wave playbackWave" aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

export default function Playback({ tts, message }) {
  const mode = tts.id === message.id ? tts.mode : "idle",
    idle = mode === "idle",
    busy = mode === "busy",
    playing = mode === "playing";
  const label = idle
    ? "Read aloud"
    : busy
      ? "Cancel audio loading"
      : playing
        ? "Pause"
        : "Resume";
  return (
    <M.div layout="position" className={"playback " + mode} transition={spring}>
      <button
        className="listen"
        title={label}
        aria-label={label}
        onClick={() => tts.play(message)}
      >
        <Swap value={mode}>
          {idle ? (
            <>
              <Volume2 />
              Read aloud
            </>
          ) : busy ? (
            <>
              <LoaderCircle className="spin" />
              Loading
            </>
          ) : playing ? (
            <Pause />
          ) : (
            <Play />
          )}
        </Swap>
        {!idle && !busy && <Wave player={tts.player} playing={playing} />}
      </button>
      {!idle && !busy && (
        <M.button
          className="stopAudio"
          title="Stop audio"
          aria-label="Stop audio"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          onClick={tts.stop}
        >
          <Square fill="currentColor" />
        </M.button>
      )}
    </M.div>
  );
}
