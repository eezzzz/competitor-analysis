"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Search,
  Star,
  BarChart3,
  TrendingUp,
  LineChart,
  Bell,
  Settings,
} from "lucide-react";

const menuItems = [
  { icon: Search, label: "회사 검색", href: "/search" },
  { icon: Star, label: "워치리스트", href: "/watchlist" },
  { icon: BarChart3, label: "Peer 비교", href: "/peer-comparison" },
  { icon: TrendingUp, label: "상대가치평가", href: "/valuation" },
  { icon: LineChart, label: "시황 모니터링", href: "/market" },
  { icon: Bell, label: "알림 (Heads-up)", href: "/notifications" },
  { icon: Settings, label: "설정", href: "#" },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="w-[240px] shrink-0 border-r border-border bg-surface flex flex-col">
      <nav className="flex-1 p-3">
        <ul className="space-y-1">
          {menuItems.map(({ icon: Icon, label, href }) => {
            const active = href !== "#" && pathname === href;
            return (
              <li key={label}>
                <Link
                  href={href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                    active
                      ? "bg-canvas text-accent font-bold"
                      : "text-text-primary hover:bg-canvas hover:text-accent"
                  }`}
                >
                  <Icon
                    size={18}
                    className={active ? "text-accent" : "text-text-secondary"}
                  />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
