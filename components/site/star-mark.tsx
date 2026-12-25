import { star } from "@/lib/tiles";

const PATH = star(50, 50, 50);

export function StarMark({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className} style={style}>
      <path d={PATH} fill="currentColor" />
    </svg>
  );
}
