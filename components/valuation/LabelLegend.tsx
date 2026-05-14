import React from "react";

export function LabelLegend() {
  return (
    <section
      className="mb-6 p-4 rounded-md border bg-[var(--color-surface)] border-[var(--color-border)]"
      aria-label="평가 라벨 범례"
    >
      <div className="text-xs text-[var(--color-text-secondary)] mb-3 font-medium">
        Gap = (현재가 − 이론가) / 이론가 &nbsp;·&nbsp; 이론가 = Peer 대푯값 ×
        대상 fundamental
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
        <LegendItem
          color="var(--color-accent)"
          bold
          label="매우 저평가"
          range="Gap < −50%"
        />
        <LegendItem
          color="var(--color-accent)"
          label="저평가"
          range="−50% ~ −10%"
        />
        <LegendItem
          color="var(--color-text-secondary)"
          label="적정"
          range="±10% 이내"
        />
        <LegendItem
          color="var(--color-negative)"
          label="고평가"
          range="+10% ~ +50%"
        />
        <LegendItem
          color="var(--color-negative)"
          bold
          label="매우 고평가"
          range="Gap > +50%"
        />
      </div>

      <div className="text-xs text-[var(--color-text-secondary)] pt-3 border-t border-[var(--color-border)] space-y-1">
        <div>
          <span
            className="font-semibold"
            style={{ color: "var(--color-negative)" }}
          >
            + Gap (양수)
          </span>{" "}
          현재가가 이론가보다 높음 → 고평가 의심
        </div>
        <div>
          <span
            className="font-semibold"
            style={{ color: "var(--color-accent)" }}
          >
            − Gap (음수)
          </span>{" "}
          현재가가 이론가보다 낮음 → 저평가 의심
        </div>
        <div className="pt-1 text-[var(--color-text-secondary)]">
          ±50% 초과 시 굵게 강조하여 큰 괴리를 표시합니다.
        </div>
      </div>
    </section>
  );
}

interface LegendItemProps {
  color: string;
  label: string;
  range: string;
  bold?: boolean;
}

function LegendItem({ color, label, range, bold = false }: LegendItemProps) {
  return (
    <div className="flex items-start gap-2">
      <span
        className="inline-block w-3 h-3 rounded-full mt-1 flex-shrink-0"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <div className="text-sm">
        <div
          className={bold ? "font-bold" : "font-semibold"}
          style={{ color }}
        >
          {label}
        </div>
        <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">
          {range}
        </div>
      </div>
    </div>
  );
}
