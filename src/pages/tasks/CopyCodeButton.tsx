import { useState } from "react";

export function CopyCodeButton({ code }: { code: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Код скопирован");
    } catch {
      setMessage("Не удалось скопировать код");
    }
  }

  return (
    <span className="copy-code">
      <button className="button button--small" type="button" onClick={() => void copy()}>Скопировать код</button>
      <span role="status">{message}</span>
    </span>
  );
}
