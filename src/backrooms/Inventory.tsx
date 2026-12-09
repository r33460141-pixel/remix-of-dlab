import { useRef } from "react";
import { Backpack, Box, Crosshair, Hand, KeyRound, Layers, Package, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { itemCount, itemName, HOTBAR_SIZE, type ItemKind } from "./inventory";
import { LEVELS, objectiveCount, rungCount, type Session } from "./rules";

const ICONS = { fists: Hand, gun: Crosshair, blocks: Box, ammo: Package, objective: KeyRound, rung: Layers };
interface Props {
  session: Session; slots: (ItemKind | null)[]; selected: number;
  onSelect: (index: number) => void; onSwap: (from: number, to: number) => void;
  onClose: () => void; open: boolean;
}
export function InventoryHud({ session: s, slots, selected, onSelect, onSwap, onClose, open }: Props) {
  const dragged = useRef<number | null>(null);
  const slot = (kind: ItemKind | null, index: number, draggable = false) => {
    const count = kind ? itemCount(s, kind) : 0, Icon = kind ? ICONS[kind] : null;
    const name = kind && count > 0 ? itemName(s, kind) : "Empty";
    return <Button key={index} variant="ghost" aria-label={`${name} · slot ${index % HOTBAR_SIZE + 1}`}
      title={kind && count > 0 ? `${name}${kind === "gun" ? ` · ${s.inv.loaded} / ${s.inv.ammo}` : count > 1 ? ` · ${count}` : ""}` : "Empty slot"}
      aria-pressed={index === selected} className={`br-slot ${index === selected ? "br-slot-selected" : ""}`}
      draggable={draggable && count > 0}
      onDragStart={(e) => { dragged.current = index; e.dataTransfer.setData("text/plain", String(index)); }}
      onDragOver={e => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (dragged.current !== null) onSwap(dragged.current, index); dragged.current = null; }}
      onClick={() => { if (index < HOTBAR_SIZE) onSelect(index); }}>
      {Icon && count > 0 && <Icon className={`br-item br-item-${kind}`} />}
      {kind && count > 0 && kind !== "fists" && <span className="br-stack">{kind === "gun" ? s.inv.loaded : count}</span>}
    </Button>;
  };
  return <>
    <nav aria-label="Hotbar" className="br-hotbar pointer-events-auto absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
      {slots.slice(0, HOTBAR_SIZE).map((kind, i) => slot(kind, i))}
    </nav>
    {open && <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-hud/75 p-3">
      <section role="dialog" aria-modal="true" aria-label="Inventory" className="br-inventory my-auto w-full max-w-lg font-mono">
        <header className="flex items-center justify-between px-4 py-3">
          <h2 className="flex items-center gap-2 text-lg"><Backpack size={20} />Inventory</h2>
          <Button variant="ghost" size="icon" aria-label="Close inventory" onClick={onClose}><X /></Button>
        </header>
        <div className="flex flex-wrap gap-x-5 gap-y-1 px-4 pb-4 text-sm">
          <span>{LEVELS[s.index].item || "Exit"} · {objectiveCount(s)}/{LEVELS[s.index].required}</span>
          {s.index === 0 && <span>Rungs · {rungCount(s)}/3</span>}
          {s.inv.gun && <span>Magazine · {s.inv.loaded}/10</span>}
        </div>
        <div className="br-inventory-grid mx-3 mb-3">{slots.slice(HOTBAR_SIZE).map((kind, i) => slot(kind, i + HOTBAR_SIZE, true))}</div>
        <div className="br-inventory-grid mx-3 mb-3">{slots.slice(0, HOTBAR_SIZE).map((kind, i) => slot(kind, i, true))}</div>
      </section>
    </div>}
  </>;
}