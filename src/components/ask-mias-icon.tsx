// Ask Mias mark: a chat bubble holding an AI spark, with a small yellow spark from the Mias brand colours.
export function AskMiasIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    <path className="ask-mias-bubble" d="M5 3.5h12.5a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3H11l-4.6 3.6c-.4.3-.9 0-.9-.4V18H5a3 3 0 0 1-3-3V6.5a3 3 0 0 1 3-3z" />
    <path className="ask-mias-spark" d="M11.25 6.4l1.05 2.95 2.95 1.05-2.95 1.05-1.05 2.95-1.05-2.95-2.95-1.05 2.95-1.05z" />
    <path className="ask-mias-spark-small" d="M20 .8l.75 1.95 1.95.75-1.95.75L20 6.2l-.75-1.95-1.95-.75 1.95-.75z" />
  </svg>;
}
