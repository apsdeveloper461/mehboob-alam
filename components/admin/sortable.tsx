"use client";

import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { Reorder, useDragControls } from "motion/react";
import { useState } from "react";

let next = 0;
const newId = () => `item-${next++}`;

type Props<T> = {
  items: T[];
  onChange: (items: T[]) => void;
  /** What one item is called, for button labels. */
  noun: string;
  label: (item: T, index: number) => string;
  children: (item: T, index: number) => React.ReactNode;
  create?: () => T;
  addLabel?: string;
  max?: number;
  empty?: string;
};

/** A list you can drag into order. The arrow buttons do the same by keyboard. */
export function Sortable<T>({ items, onChange, noun, label, children, create, addLabel, max = 100, empty }: Props<T>) {
  const [ids, setIds] = useState(() => items.map(newId));
  if (ids.length !== items.length) setIds(items.map((_, i) => ids[i] ?? newId()));

  const arrange = (order: string[]) => {
    onChange(order.map((id) => items[ids.indexOf(id)]));
    setIds(order);
  };
  const move = (from: number, to: number) => {
    const order = [...ids];
    order.splice(to, 0, ...order.splice(from, 1));
    arrange(order);
  };

  return (
    <div>
      {items.length === 0 && empty && <p className="text-base text-ink-soft">{empty}</p>}
      <Reorder.Group axis="y" values={ids} onReorder={arrange} className="space-y-3">
        {items.map((item, i) => (
          <Row
            key={ids[i] ?? i}
            id={ids[i]}
            name={`${noun} ${label(item, i) || i + 1}`}
            up={i > 0 ? () => move(i, i - 1) : undefined}
            down={i < items.length - 1 ? () => move(i, i + 1) : undefined}
            remove={() => {
              onChange(items.filter((_, j) => j !== i));
              setIds(ids.filter((_, j) => j !== i));
            }}
          >
            {children(item, i)}
          </Row>
        ))}
      </Reorder.Group>
      {create && items.length < max && (
        <button
          type="button"
          className="btn btn-line mt-4 min-h-11 py-2"
          onClick={() => {
            onChange([...items, create()]);
            setIds([...ids, newId()]);
          }}
        >
          {addLabel ?? `Add ${noun}`}
        </button>
      )}
    </div>
  );
}

const iconButton = "flex size-9 items-center justify-center rounded text-ink-soft hover:bg-line hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";

function Row({ id, name, up, down, remove, children }: { id: string; name: string; up?: () => void; down?: () => void; remove: () => void; children: React.ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={controls} className="relative flex gap-2 rounded-md bg-glaze p-3" whileDrag={{ zIndex: 5, boxShadow: "0 14px 34px rgb(18 32 90 / 0.22)" }}>
      <span
        aria-hidden="true"
        onPointerDown={(e) => controls.start(e)}
        className="flex w-7 shrink-0 cursor-grab touch-none items-start justify-center pt-2 text-ink-soft active:cursor-grabbing"
      >
        <GripVertical size={18} />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      <div className="flex shrink-0 flex-col">
        <button type="button" className={iconButton} disabled={!up} onClick={up} aria-label={`Move ${name} up`}>
          <ArrowUp size={17} />
        </button>
        <button type="button" className={iconButton} disabled={!down} onClick={down} aria-label={`Move ${name} down`}>
          <ArrowDown size={17} />
        </button>
        <button type="button" className={`${iconButton} hover:text-pomegranate`} onClick={remove} aria-label={`Remove ${name}`}>
          <Trash2 size={16} />
        </button>
      </div>
    </Reorder.Item>
  );
}
