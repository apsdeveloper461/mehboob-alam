/** A label that rolls over to a copy of itself when its link or button (class "roll-host" or "btn") is hovered. */
export function Roll({ children }: { children: string }) {
  return (
    <span className="roll">
      <span className="roll-text" data-text={children}>
        {children}
      </span>
    </span>
  );
}
