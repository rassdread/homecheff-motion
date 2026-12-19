"use client";

export function StudioPayConfirm(props: {
  title: string;
  estimate: string;
  variable: string;
  label: string;
  busy: boolean;
  done: boolean;
  doneMessage: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  return (
    <section className="s2-pay">
      <strong>{props.title}</strong>
      <p>{props.estimate}</p>
      <p>{props.variable}</p>
      {props.done ? <p>{props.doneMessage}</p> : (
        <button className="s2-primary" type="button" disabled={props.busy || props.disabled} onClick={() => { if (!props.busy) props.onConfirm(); }}>
          {props.busy ? "Bezig, één aanvraag…" : props.label}
        </button>
      )}
    </section>
  );
}
