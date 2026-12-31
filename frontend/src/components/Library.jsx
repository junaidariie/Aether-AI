import { useRef, useState } from "react";
import { motion as M } from "motion/react";
import {
  FileText,
  UploadCloud,
  X,
  LoaderCircle,
  RotateCcw,
  CloudUpload,
} from "lucide-react";
import {
  HoldConfirm,
  SkeletonCard,
  MorphButton,
  Ticker,
  DrawCheck,
} from "./motion";
import { Modal } from "./Common";
import { demo } from "../services/api";
import { validate } from "../services/knowledgeBaseService";
export function Drop({ kb, children, className }) {
  const [hover, set] = useState(false);
  return (
    <M.div
      className={className + (hover ? " drop" : "")}
      animate={{ scale: hover ? 1.01 : 1 }}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files")) set(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        set(false);
        kb.add(e.dataTransfer.files);
      }}
    >
      {children}
      {hover && (
        <div className="dropMask">
          <CloudUpload />
          Drop PDFs to index
        </div>
      )}
    </M.div>
  );
}
export default function Library({ kb: k }) {
  const ref = useRef(),
    pick = () => ref.current.click();
  const bad = k.items.filter((i) => i.error),
    retry = bad.filter((i) => !validate(i.file)).map((i) => i.file);
  const pct = k.items.find((i) => i.state === "busy")?.pct;
  const state = k.busy
    ? pct === 100
      ? "index"
      : "busy"
    : bad.length
      ? "error"
      : k.items.length
        ? "success"
        : "idle";
  return (
    <Modal
      title="Knowledge base"
      drawer
      className="library"
      close={() => k.set(false)}
    >
      <p>
        {demo
          ? "Sample indexing only. Files stay on your device."
          : "PDFs are available only in this conversation."}
      </p>
      <Drop kb={k} className="dropzone">
        <input
          type="file"
          hidden
          multiple
          accept="application/pdf,.pdf"
          ref={ref}
          onChange={(e) => {
            k.add(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          onClick={pick}
          className="filepick"
          disabled={k.busy || !!k.removing}
        >
          <UploadCloud />
          Drop PDFs here<small>Up to 20 MB per file</small>
        </button>
        <MorphButton
          className="primary"
          disabled={k.busy || !!k.removing}
          onClick={() => (retry.length ? k.add(retry) : pick())}
          state={state}
          progress={pct}
          states={{
            busy: (
              <>
                Uploading <Ticker roll value={pct} />%
              </>
            ),
            index: (
              <>
                <LoaderCircle className="spin" />
                Indexing…
              </>
            ),
            success: (
              <>
                <DrawCheck />
                Indexed · Upload more
              </>
            ),
            error: (
              <>
                <RotateCcw />
                Retry
              </>
            ),
          }}
        >
          Upload PDFs
        </MorphButton>
        {k.error && (
          <div className="row error">
            {k.error}
            <button onClick={k.refresh}>Retry</button>
            <button
              className="icon"
              aria-label="Dismiss"
              onClick={k.clearError}
            >
              <X />
            </button>
          </div>
        )}
        {k.items
          .filter(
            (x) =>
              x.state !== "success" ||
              !k.docs.some((d) => d.filename === x.file.name),
          )
          .map((x, i) => (
            <M.div
              className={"fileRow " + (x.error ? "error" : "")}
              key={x.id}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{
                opacity: 1,
                scale: 1,
                x: x.error ? [0, -3, 3, -3, 0] : 0,
              }}
              transition={{ delay: Math.min(5, i) * 0.04, duration: 0.23 }}
            >
              {x.state === "success" ? (
                <DrawCheck />
              ) : (
                <svg viewBox="0 0 20 20">
                  <M.circle
                    cx="10"
                    cy="10"
                    r="8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    animate={{ pathLength: x.pct / 100 }}
                  />
                </svg>
              )}
              <div className="grow">
                <div className="ell">{x.file.name}</div>
                <small>
                  {x.error ||
                    (x.state === "success" ? (
                      <>
                        <Ticker roll value={x.chunks ?? 0} /> chunks
                      </>
                    ) : x.pct === 100 ? (
                      "Indexing…"
                    ) : (
                      x.pct + "%"
                    ))}
                </small>
              </div>
              {!k.busy && (
                <button
                  className="icon"
                  aria-label="Dismiss file"
                  onClick={() => k.dismiss(x.id)}
                >
                  <X />
                </button>
              )}
            </M.div>
          ))}
        <h3>Indexed documents</h3>
        {k.loading && !k.docs.length ? (
          <SkeletonCard className="doc" loading />
        ) : k.docs.length ? (
          k.docs.map((d, i) => {
            const id = d.document_id ?? d.id;
            return (
              <SkeletonCard key={id} className="doc" index={i}>
                <div className="fileRow">
                  <FileText />
                  <div className="grow">
                    <div className="ell">{d.filename || d.name}</div>
                    <small>
                      <Ticker
                        roll
                        value={d.chunks ?? d.chunk_count ?? d.total_chunks ?? 0}
                      />{" "}
                      chunks
                    </small>
                  </div>
                  {k.removing === id ? (
                    <LoaderCircle className="spin" />
                  ) : (
                    !k.removing &&
                    !k.busy &&
                    id != null && (
                      <HoldConfirm
                        compact
                        label={"Delete " + (d.filename || "PDF")}
                        action={() => k.remove(id)}
                      />
                    )
                  )}
                </div>
              </SkeletonCard>
            );
          })
        ) : (
          <small>No PDFs in this conversation.</small>
        )}
      </Drop>
    </Modal>
  );
}
