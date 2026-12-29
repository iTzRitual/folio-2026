import { useEffect, useRef, useState } from "react";
import { attachLocalPlayback } from "@/lib/localPlayback";
import type { RecordPlayer } from "@/lib/recordPlayer";
import styles from "./deckPlayer.module.css";

export function LocalTracks({ files, player }: { files: File[]; player: RecordPlayer }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [selection, select] = useState<File>();
  const [error, setError] = useState("");
  const index = selection ? Math.max(0, files.indexOf(selection)) : 0;
  const current = files[index];

  useEffect(() => {
    const audio = ref.current!;
    const release = attachLocalPlayback(player, audio, () => setError("Press play to start"));
    return release;
  }, [player]);

  useEffect(() => {
    const audio = ref.current!;
    const url = URL.createObjectURL(current);
    audio.src = url;
    void audio.play().catch((e: unknown) => {
      if (audio.src === url && e instanceof Error && e.name === "NotAllowedError") setError("Press play to start");
    });
    return () => { URL.revokeObjectURL(url); };
  }, [current]);

  return <div className={styles.local}>
    <audio ref={ref} controls preload="metadata" aria-label="Local audio" onPlaying={() => setError("")}
      onError={() => { if (ref.current?.hasAttribute("src")) setError("Unable to play this file"); }}
      onEnded={() => { if (index + 1 < files.length) select(files[index + 1]); }} />
    <p role="status">{error || "On this device only"}</p>
    <ol>
      {files.map((file, i) => <li key={i}>
        <button type="button" aria-current={file === current ? "true" : undefined} onClick={() => {
          if (file === current) player.audio?.toggle();
          else select(file);
        }}>{file.name}</button>
      </li>)}
    </ol>
  </div>;
}
